import asyncio
import re
from datetime import datetime, timedelta
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from loguru import logger
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.analysis_results import TestResult, format_test_results, load_analysis_test_results
from backend.api.ai_jobs import check_prompt_size, has_active_ai_job, start_ai_job
from backend.api.common import AI_MODEL, GENDER_NEUTRAL_RULE, ai_endpoint, get_session, run_in_background
from backend.api.security import validate_twa_data
from backend.billing import can_use, refund, refund_charge
from backend.bonuses import award
from backend.database.models import BehavioralReport, Category, ContentLog, DiaryEntry, Test, User
from backend.diary_journey import Reflection, apply_reflection, checked_focus, pending_step, report_notes, suggested_step
from backend.diary_streak import award_diary_streak, diary_streaks
from backend.diary_text import format_diary_entry
from backend.token_usage import complete_charge
from settings import settings

router = APIRouter()
MAX_DIARY_TEXT = 12_000
MAX_DIARY_ADDITIONS = 24_000
MAX_ACTIVE_DICTATIONS = 3
_active_dictations: set[int] = set()


def _diary_text(value, empty_message, limit=MAX_DIARY_TEXT):
    if not isinstance(value, str) or not value.strip():
        raise HTTPException(400, empty_message)
    if len(value) > limit:
        raise HTTPException(413, f"В поле дневника может быть не больше {limit} символов.")
    return value.strip()


def _entry_fields(data: dict) -> tuple[str, str]:
    # Единое поле хранится в event. Для старых версий приложения принимаем и два отдельных поля.
    if "text" in data:
        limit = 2 * MAX_DIARY_TEXT + len("Событие: \n\nРеакция: ")
        return _diary_text(data["text"], "Напиши, что произошло и какой была твоя реакция.", limit), ""
    return (
        _diary_text(data.get("event"), "Заполни событие и реакцию."),
        _diary_text(data.get("reaction"), "Заполни событие и реакцию."),
    )


def _serialize_diary_entry(e: DiaryEntry) -> dict:
    return {
        "id": e.id,
        "date": e.date.isoformat(),
        "event": e.event,
        "reaction": e.reaction,
        "addition": e.addition,
        "rating": e.rating,
        "version": e.updated_at.isoformat(),
        "journey": e.journey,
        "suggestion": suggested_step(e) if not (e.journey or {}).get("step") else None,
        "portrait_match_score": e.portrait_match_score,
        "portrait_match_explanation": e.portrait_match_explanation
    }


async def _start_reaction_analysis(
    user_id: int, entry_id: int, session: AsyncSession, follow_up: dict | None = None, *, prepare=None,
) -> bool:
    """Запускает разбор в фоне, если есть хотя бы один результат и Premium или хватает баланса.
    Фронт по ответу решает, ждать ли разбор. follow_up — прежний разбор и дополнение к нему (см. add_diary_addition)."""
    test_results = await load_analysis_test_results(session, user_id, require_all_categories=False)
    if not test_results:
        return False
    try:
        await start_ai_job(session, user_id, "diary_answer", lambda charged: _analyze_reaction_bg(
            user_id, entry_id, test_results, charged, follow_up,
        ), prepare=prepare)
    except HTTPException as error:
        if prepare is not None and error.status_code in {429, 503}:
            # Leave the addition in the form for retry if we could not reserve an AI slot.
            raise
        return False
    return True

# Эндпоинт 2: Получение записей дневника за месяц
@router.get("/api/diary")
async def get_diary_entries(
    year: int,
    month: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")

    from sqlalchemy import extract
    query = select(DiaryEntry).where(
        DiaryEntry.user_id == user_id,
        extract('year', DiaryEntry.date) == year,
        extract('month', DiaryEntry.date) == month
    )
    filtered = (await session.execute(query)).scalars().all()

    return [_serialize_diary_entry(e) for e in filtered]

# Эндпоинт 2.1: Экран «Сегодня» — записи за последние 7 дней и серия дней подряд.
# Сегодняшнюю дату присылает клиент: день пользователя зависит от его часового пояса
@router.get("/api/diary/overview")
async def get_diary_overview(
    today: str,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
    timezone: str | None = None,
    include_pending_step: bool = False,
):
    user_id = user_data.get("id")
    try:
        today_date = datetime.strptime(today, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="today должен быть в формате YYYY-MM-DD") from None

    week_start = today_date - timedelta(days=min(6, today_date.toordinal() - 1))
    entries = (await session.execute(
        select(DiaryEntry)
        .where(DiaryEntry.user_id == user_id, DiaryEntry.date >= week_start, DiaryEntry.date <= today_date)
        .order_by(DiaryEntry.date, DiaryEntry.id)
    )).scalars().all()

    return {
        "entries": [_serialize_diary_entry(e) for e in entries],
        **({"pending_step": await pending_step(session, user_id)} if include_pending_step else {}),
        **await diary_streaks(session, user_id, today_date, timezone),
    }

# Эндпоинт 2.2: Одна запись — фронт опрашивает её, пока идёт разбор
@router.get("/api/diary/{entry_id}")
async def get_diary_entry(
    entry_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    entry = (await session.execute(
        select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id)
    )).scalars().first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    return _serialize_diary_entry(entry)


@router.get("/api/journey")
async def journey_progress(
    user: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session),
):
    # Полная история нужна только на экране уровней. Содержимое записей не передаём.
    entries = select(DiaryEntry.id).where(DiaryEntry.user_id == user["id"])
    completed = entries.where(DiaryEntry.journey["outcome"].as_string().is_not(None))
    reports = select(BehavioralReport.id).where(BehavioralReport.user_id == user["id"])
    row = await session.execute(select(
        entries.exists().label("has_entry"),
        completed.exists().label("has_outcome"),
        reports.exists().label("has_report"),
    ))
    return dict(row.mappings().one())


# Эндпоинт 3: Создание записи в дневнике
@router.post("/api/diary")
async def create_diary_entry(
    data: dict,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    try:
        entry_date = datetime.strptime(data.get("date", ""), "%Y-%m-%d").date()
    except (TypeError, ValueError):
        raise HTTPException(400, "Укажи дату в формате YYYY-MM-DD.") from None
    event, reaction = _entry_fields(data)
    rating = data.get("rating")
    if rating is not None and (type(rating) is not int or not -(2**31) <= rating < 2**31):
        raise HTTPException(400, "Оценка должна быть целым числом.")

    # Не тратим награду за эту запись на автоматический ответ, если до неё листиков не хватало.
    raw = data.get("focus")
    run_id = None
    if data.get("guide_run") is not None:
        try:
            run_id = str(UUID(str(data["guide_run"])))
        except ValueError:
            raise HTTPException(400, "Не удалось определить начало записи.") from None
        # Один путь — одна запись даже при параллельной отправке из двух вкладок.
        # Одинаковый текст в новом пути — самостоятельная запись.
        await session.execute(select(User.id).where(User.id == user_id).with_for_update())
        existing = await session.scalar(select(DiaryEntry).where(
            DiaryEntry.user_id == user_id, DiaryEntry.journey["guide_run"].as_string() == run_id,
        ))
        if existing:
            return {"id": existing.id, "status": "success", "entry": _serialize_diary_entry(existing),
                    "analysis_started": existing.portrait_match_score is None and has_active_ai_job(user_id)}
    if isinstance(raw, dict) and "guide_key" in raw:
        from backend.api.routers.guide import checked_question
        focus = await checked_question(session, user_id, raw)
    else:
        focus = await checked_focus(session, user_id, raw)
    if not focus and "dialogue_question" in data:
        # Это реплика интерфейса. Не дописываем её к словам человека и не выдаём за вопрос из теста.
        focus = {"dialogue": _diary_text(data["dialogue_question"], "Нужен вопрос дневника.", 600)}
    if run_id:
        focus = {**(focus or {}), "guide_run": run_id}
    can_answer = data.get("analyze", True) is True and can_use(await session.get(User, user_id), "diary_answer")
    created_at = datetime.utcnow()
    new_entry = DiaryEntry(
        user_id=user_id,
        created_at=created_at,
        date=entry_date,
        event=event,
        reaction=reaction,
        journey=focus,
        rating=rating,
    )
    session.add_all([new_entry, ContentLog(user_id=user_id, kind="diary_entry", created_at=created_at)])
    await session.flush()
    await award_diary_streak(session, user_id, created_at, data.get("timezone"))
    await session.commit()
    await session.refresh(new_entry)

    # Разбор запускается только здесь: фронт его не дублирует, а ждёт, опрашивая запись
    saved = _serialize_diary_entry(new_entry)
    analysis_started = can_answer and await _start_reaction_analysis(user_id, saved["id"], session)

    return {"id": saved["id"], "status": "success", "analysis_started": analysis_started, "entry": saved}

# Диктовка: аудио из формы записи → текст. Распознаёт свой сервис stt (stt/app.py), без ИИ-агента.
# Доступ на первые 21 сутки, с Premium или одна пробная диктовка (backend/dictation.py)
@router.post("/api/diary/transcribe")
async def transcribe_dictation(request: Request, user_data: dict = Depends(validate_twa_data)):
    user_id = user_data["id"]
    if user_id in _active_dictations:
        raise HTTPException(429, "Твоя диктовка уже распознаётся.")
    if len(_active_dictations) >= MAX_ACTIVE_DICTATIONS:
        raise HTTPException(503, "Диктовка сейчас занята. Попробуй чуть позже.", headers={"Retry-After": "10"})
    _active_dictations.add(user_id)
    try:
        return await _transcribe_dictation(request, user_id)
    finally:
        _active_dictations.discard(user_id)


async def _transcribe_dictation(request: Request, user_id: int):
    import time

    import httpx
    from backend import dictation
    from backend.alerts import raise_alert
    from backend.billing import has_free_access, is_premium
    from backend.database import async_session
    from backend.database.models import User
    from backend.redis_db import async_redis

    # Короткие сессии к базе: соединение не должно висеть, пока запись ждет очереди на распознавание
    free = trial = False
    if not getattr(request.app.state, "test_dialogue", False):
        async with async_session() as session:
            user = await session.get(User, user_id)
            free = has_free_access(user)
            trial = not (free or is_premium(user))
            if trial and request.headers.get("X-ABC-Expect-Free") == "1":
                raise HTTPException(409, "Бесплатный период закончился. Обнови страницу перед диктовкой.")
            if trial and await dictation.trial_used(session, user_id):
                raise HTTPException(status_code=403, detail="Диктовка доступна с Premium")
    # Пробную диктовку нельзя запустить дважды параллельно
    trial_key = f"dictation-trial:{user_id}"
    if trial and not await async_redis.set(trial_key, 1, ex=10 * 60, nx=True):
        raise HTTPException(status_code=409, detail="Пробная диктовка уже распознаётся")

    try:
        refusal = None if free else await dictation.check_limits(user_id)
        if refusal:
            raise HTTPException(status_code=429, detail=refusal)

        audio = bytearray()
        try:
            async with asyncio.timeout(40):
                async for chunk in request.stream():
                    if len(audio) + len(chunk) > dictation.MAX_BYTES:
                        raise HTTPException(413, "Запись слишком длинная")
                    audio.extend(chunk)
        except TimeoutError:
            raise HTTPException(408, "Истекло время отправки записи") from None
        if not audio:
            raise HTTPException(status_code=400, detail="Пустая запись")

        unavailable = "Распознавание речи сейчас недоступно. Попробуй позже или напиши текстом"
        started = time.monotonic()
        try:
            async with asyncio.timeout(180), httpx.AsyncClient(timeout=180) as client:
                res = await client.post(f"{settings.STT_URL}/transcribe", content=bytes(audio))
        except (httpx.HTTPError, TimeoutError) as error:
            logger.warning("STT unavailable: {}", type(error).__name__)
            await dictation.record(user_id, "error", trial, total=time.monotonic() - started)
            run_in_background(raise_alert("stt_down", "Диктовка не работает", f"Сервис распознавания не ответил: {type(error).__name__}"))
            raise HTTPException(status_code=503, detail=unavailable) from None
        if res.status_code == 413:
            raise HTTPException(status_code=413, detail="Запись слишком длинная")
        if res.status_code == 422:
            raise HTTPException(status_code=400, detail="Не удалось прочитать запись. Попробуй ещё раз")
        if res.status_code == 503:
            raise HTTPException(503, "Диктовка сейчас занята. Попробуй чуть позже.", headers={"Retry-After": "10"})
        if res.status_code != 200:
            logger.warning("STT HTTP error: {}", res.status_code)
            await dictation.record(user_id, "error", trial, total=time.monotonic() - started)
            run_in_background(raise_alert("stt_down", "Диктовка не работает", f"Сервис распознавания ответил {res.status_code}"))
            raise HTTPException(status_code=503, detail=unavailable)

        result = res.json()
        text = (result.get("text") or "").strip()
        await dictation.record(
            user_id, "ok" if text else "empty", trial, result, total=time.monotonic() - started, metered=not free,
        )
        return {"text": text, "trial_used": trial and bool(text)}
    finally:
        if trial:
            await async_redis.delete(trial_key)

# Эндпоинт 3.1: Дописать запись (дневник попросил подробностей) — старый разбор сбрасывается, запускается новый
@router.patch("/api/diary/{entry_id}")
async def update_diary_entry(
    entry_id: int,
    data: dict,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    entry = (await session.execute(
        select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id)
    )).scalars().first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    entry.event, entry.reaction = _entry_fields(data)
    entry.portrait_match_score = None
    entry.portrait_match_explanation = None
    await session.commit()

    analysis_started = await _start_reaction_analysis(user_id, entry.id, session)
    return {"status": "success", "analysis_started": analysis_started}

async def _entry_for_addition(session: AsyncSession, user_id: int, entry_id: int) -> DiaryEntry:
    entry = (await session.execute(
        select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id).with_for_update()
    )).scalars().first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    return entry


def _append_text(earlier_addition: str | None, text: str) -> str:
    addition = f"{earlier_addition}\n\n{text}" if earlier_addition else text
    if len(addition) > MAX_DIARY_ADDITIONS:
        raise HTTPException(413, f"В дополнениях может быть не больше {MAX_DIARY_ADDITIONS} символов.")
    return addition


@router.post("/api/diary/{entry_id}/reflection")
async def reflect_on_entry(
    entry_id: int,
    data: Reflection,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    entry = await _entry_for_addition(session, user_data["id"], entry_id)
    if has_active_ai_job(user_data["id"]):
        raise HTTPException(409, "Дождись завершения текущего разбора и сохрани отметки ещё раз.")
    # В старом клиенте шаг принимался и закрывался через /reflection без этапа попытки.
    journey = entry.journey or {}
    if data.action == "finish" and journey.get("planned") and not journey.get("attempted"):
        raise HTTPException(409, "Сначала отметь попытку.")
    apply_reflection(entry, data)
    await session.commit()
    await session.refresh(entry)
    return _serialize_diary_entry(entry)


@router.post("/api/diary/{entry_id}/memory")
async def add_diary_memory(
    entry_id: int,
    data: dict,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    """Подтверждённый итог из «А помнишь?» попадает в отчёты без повторного разбора и списаний."""
    user_id = user_data["id"]
    entry = await _entry_for_addition(session, user_id, entry_id)
    text = _diary_text(data.get("text"), "Напиши итог наблюдения.")
    # При повторе запроса после обрыва связи не дописываем тот же итог дважды.
    if entry.addition != text and not (entry.addition or "").endswith(f"\n\n{text}"):
        # Изменение текста во время генерации сделало бы уже оплаченный ответ неактуальным.
        if has_active_ai_job(user_id):
            raise HTTPException(409, "Дождись завершения текущего разбора и сохрани итог ещё раз.")
        entry.addition = _append_text(entry.addition, text)
        await session.commit()
    return {"status": "success", "addition": entry.addition, "analysis_started": False}


# Эндпоинт 3.2: Дополнить запись — текст дописывается к записи, не меняя её, и дневник читает её заново.
# Если новый разбор не запустить (нет результатов тестов или не хватает баланса), сохраняем прежний ответ
@router.post("/api/diary/{entry_id}/addition")
async def add_diary_addition(
    entry_id: int,
    data: dict, # {"text": "..."}
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    entry = await _entry_for_addition(session, user_id, entry_id)
    text = _diary_text(data.get("text"), "Напишите, что хотите добавить")
    earlier_addition = entry.addition
    addition = _append_text(earlier_addition, text)
    previous = entry.portrait_match_score, entry.portrait_match_explanation
    # Дневник продолжает разговор о записи: видит свой прежний разбор и отвечает на дополнение к нему
    follow_up = {
        "score": previous[0],
        "reply": previous[1],
        "earlier_addition": earlier_addition,
        "text": text,
        "entry_text": (entry.event, entry.reaction, addition),
    } if previous[0] is not None and previous[1] else None
    async def prepare():
        # Сохраняем дополнение после того, как для его разбора зарезервировано место.
        entry.addition = addition
        entry.portrait_match_score = None
        entry.portrait_match_explanation = None
        await session.commit()

    save_only = data.get("analyze") is False
    if save_only and has_active_ai_job(user_id):
        raise HTTPException(409, "Дождись ответа дневника и сохрани дополнение.")
    analysis_started = not save_only and await _start_reaction_analysis(
        user_id, entry.id, session, follow_up, prepare=prepare,
    )
    if not analysis_started:
        entry.addition = addition
        entry.portrait_match_score, entry.portrait_match_explanation = previous
        await session.commit()

    await session.refresh(entry)
    return {"status": "success", "addition": entry.addition, "analysis_started": analysis_started,
            "entry": _serialize_diary_entry(entry)}

# Эндпоинт 4: Удаление записи из дневника
@router.delete("/api/diary/{entry_id}")
async def delete_diary_entry(
    entry_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    
    # Находим запись по id и проверяем, что она принадлежит пользователю
    query = select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id)
    result = await session.execute(query)
    entry = result.scalars().first()
    
    if not entry:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Entry not found or unauthorized")
        
    await session.delete(entry)
    await session.commit()
    
    return {"status": "success"}

# Эндпоинт 4.5: Удаление оценки дня у записи
@router.delete("/api/diary/{entry_id}/rating")
async def delete_diary_rating(
    entry_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    query = select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id)
    entry = (await session.execute(query)).scalars().first()
    
    if not entry:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Entry not found")
        
    entry.rating = None
    await session.commit()
    return {"status": "success"}

# Промпт ИИ-разбора записей дневника — в отдельном файле, чтобы его можно было менять, не трогая код.
DIARY_PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"
DIARY_ANALYSIS_PROMPT = (DIARY_PROMPTS_DIR / "diary_analysis.txt").read_text(encoding="utf-8").strip()
DIARY_ANALYSIS_MISSING_TESTS = (DIARY_PROMPTS_DIR / "diary_missing_tests.txt").read_text(encoding="utf-8").strip()

# Формат ответа читает парсер в _analyze_reaction_bg (оценка → шкала в приложении, текст → разбор),
# поэтому он живёт в коде, а не в файле промпта.
DIARY_ANALYSIS_OUTPUT_FORMAT = """ТЕХНИЧЕСКИЙ ФОРМАТ ВЫВОДА (обязателен: ответ разбирает программа)

Шаги гейт, парсер, аналитик, валидатор и самопроверка выполняй про себя и в ответ не выводи.

Первая строка — одно число от 0 до 100: насколько описанная реакция согласуется с относящимися к ситуации результатами тестов. Это приблизительная оценка, не оценка правильности реакции. Учитывай только доступные данные.
Вторая строка — ровно три знака: ===
Дальше — только текст для человека в Markdown: пять частей генератора, каждая начинается с заголовка на отдельной строке:
## Зеркало
## Мои предположения
## Что можно дополнить
## Могу предложить попробовать
## Что проверить после

Между заголовком и текстом, а также между абзацами оставляй пустую строку. Один абзац — одна мысль, обычно 1–2 предложения.
В первом абзаце «Зеркала» выдели **жирным** короткую ключевую фразу о связи события и реакции. Уточнения вынеси в следующие абзацы. Если важны именно слова человека, приведи короткую дословную цитату из записи отдельной строкой с префиксом > и пробелом. Не придумывай цитаты.
В «Моих предположениях» каждую гипотезу начни с новой строки маркированного списка. Короткую подпись с уровнем уверенности выдели жирным, например «- **Вероятная:** …». Пояснение продолжай в той же строке обычным текстом.
В «Что можно дополнить» оставь одно наблюдение отдельным абзацем. В «Могу предложить попробовать» выдели **само действие**. Нумерованный список используй, только если у этого действия есть последовательные шаги.
Если действие уместно, оно должно занимать около минуты. Если подходящего шага нет, напиши «Действие не предлагается».
Если перед записью есть вопрос к дневнику, учти его при выборе акцента в «Зеркале» и действии. Сам вопрос не считается описанием события, реакции или других фактов о человеке.
В «Что проверить после» напиши один вопрос *курсивом* в отдельном абзаце. Завершающую фразу оставь обычным текстом.
Не выделяй жирным целые абзацы. Не используй таблицы, декоративные символы и дополнительные вводные фразы. Не добавляй текст ради заполнения формата и не повторяй один вывод в нескольких частях.

Если разбора нет, первая строка — слово НЕТ (а не число):
— сработал гейт — после === только вопрос по шаблону гейта;
— видишь признаки кризиса — после === только кризисный ответ;
— событие — бессмысленный набор символов или спам — после === фраза «Недостаточно данных для разбора.»

В вопросе гейта называй недостающее простыми словами, а не названиями слотов. Человек может описать событие и реакцию в одном тексте без подписей. Выдели их по смыслу, не требуй разметки или разделения на поля. Поясни, чего именно не хватает: например, «что конкретно произошло — где, с кем, что происходило с тобой в тот момент» или «какие ещё чувства и мысли появились, кроме усталости». Сам шаблон «В записи: … Для разбора не хватает … Опиши заново, добавив их.» сохраняй."""

# Оценка, которую сохраняем, когда модель не делала разбор (гейт, кризис, спам): приложение не показывает шкалу
NO_ANALYSIS_SCORE = -1


async def _analyze_reaction_bg(
    user_id: int, entry_id: int, test_results: list[TestResult], charged: int | None, follow_up: dict | None = None,
):
    result = await _run_reaction_analysis(user_id, entry_id, test_results, follow_up, charged)
    if result is None:
        await refund(user_id, charged)
        # Сбой ИИ после дополнения не должен стирать оплаченный прежний ответ
        if follow_up:
            await _restore_reply(user_id, entry_id, follow_up)
    return result


async def _restore_reply(user_id: int, entry_id: int, follow_up: dict):
    from backend.database import async_session
    async with async_session() as db:
        entry = (await db.execute(select(DiaryEntry).where(
            DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id,
        ).with_for_update())).scalars().first()
        if entry and entry.portrait_match_score is None and (entry.event, entry.reaction, entry.addition) == follow_up["entry_text"]:
            entry.portrait_match_score = follow_up["score"]
            entry.portrait_match_explanation = follow_up["reply"]
            await db.commit()


def _follow_up_messages(follow_up: dict) -> list:
    """Прежний разбор — ответ ассистента в том же формате, дополнение — следующая реплика человека"""
    score = "НЕТ" if follow_up["score"] == NO_ANALYSIS_SCORE else str(follow_up["score"])
    return [
        {"role": "assistant", "content": f"{score}\n===\n{follow_up['reply']}"},
        {"role": "user", "content": (
            "Человек дополнил эту запись после твоего ответа.\n"
            "Дополнение: " + follow_up["text"] + "\n\n"
            "Сделай новый полный разбор записи вместе с дополнением в том же формате. "
            "Учитывай прежний ответ как контекст разговора, а выводы проверь по записи и переданным результатам тестов. "
            "Если дополнение отвечает на «Что можно дополнить» или проверяет твоё предположение, скажи, что это меняет. "
            "Оценку пересчитай по записи целиком."
        )},
    ]


async def _run_reaction_analysis(
    user_id: int, entry_id: int, test_results: list[TestResult], follow_up: dict | None = None, charged: int | None = None,
):
    import httpx
    from backend.database import async_session

    try:
        ai_url, ai_token = ai_endpoint()
        if not ai_url or not ai_token:
            logger.warning("Diary AI endpoint is not configured")
            return None

        query = select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id)
        async with async_session() as db:
            # Если сохранение итога началось раньше разбора, читаем уже зафиксированную версию.
            entry = (await db.execute(query.with_for_update())).scalars().first()
            if entry is None:
                return None
            entry_text = entry.event, entry.reaction, entry.addition
            journey = entry.journey or {}
            if follow_up and entry_text != follow_up["entry_text"]:
                return None
            completed_ids = [result.test_id for result in test_results]
            missing_tests = (await db.execute(
                select(Test.name, Category.name, Test.description)
                .join(Category)
                .where(Test.id.not_in(completed_ids))
                .order_by(Test.id)
            )).all()

        missing_tests_text = "\n".join(
            f"«{name}» ({category})" + (f" — {description.strip()}" if description else "")
            for name, category, description in missing_tests
        )
        if ai_url == "http://test-ember:8001/v1/chat/completions":
            # На полигоне подбор — отдельное действие в диалоге или каталоге.
            tests_context = (
                "Опирайся только на переданные результаты, связанные с этой записью. "
                "Не перечисляй отсутствующие данные и не предлагай тесты ни в одной части разбора. "
                "В «Зеркале» отрази саму ситуацию, даже если ни один результат к ней не относится.\n\n"
                "КАРТОЧКИ РАЗБОРА. Только для полноценного разбора из пяти частей. Сохрани заголовки и порядок. "
                "В каждой части человек сначала видит только первый абзац. Он должен быть понятен сам по себе. "
                "Главную мысль вырази в двух коротких предложениях, максимум в трёх (до 180 знаков). "
                "Если хватает одной фразы, остановись. Пиши так, как сказал бы близкому человеку вслух. "
                "Одна фраза — одна мысль. Выбирай простые глаголы. Не пиши вводных и слова «Кратко». "
                "Не перечисляй, чего человек не написал. Сохраняй различие между фактом и догадкой. "
                "Если человек сомневается, сохрани это сомнение, не усиливай его до уверенности в неудаче. "
                "Не заменяй поступок выдуманной репликой. Для обращения выбирай настоящее время или безличные "
                "обороты, например «тебя тревожит» или «было трудно».\n"
                "«Зеркало» начни с того, что произошло и как человек отреагировал. Если был вопрос, ответь на него. "
                "Дальше через пустую строку добавь только новые детали. Не пересказывай первый абзац. "
                "Цитата уместна, если она помогает понять реакцию. Связь с тестом показывай только как гипотезу "
                "и только если её поддерживает конкретная деталь записи. Тест об интересах не измеряет способности. "
                "Не делай выводов о навыках, о том, что человеку плохо даётся, или о причинах его реакции по тесту. "
                "Если прямой связи нет, пропусти её без комментария. Не подгоняй ситуацию под профиль.\n"
                "В «Моих предположениях» сначала назови возможное объяснение со словом «возможно» или «похоже». "
                "Говори о том, что могло задеть человека и почему ему это важно. Избегай отвлечённых фраз "
                "вроде «реакция на разрыв между задуманным и происходящим». "
                "Затем через пустую строку дай другие версии, только если есть опора в записи. "
                "Не повторяй основной вывод. В «Что можно дополнить» оставь одно короткое наблюдение. "
                "В «Могу предложить попробовать» сразу назови одно законченное действие. "
                "«Что проверить после» начни с отдельного короткого вопроса. Не добавляй текст ради объёма. "
                "Если первая строка НЕТ, эти правила карточек не применяй."
            )
        elif missing_tests:
            tests_context = (
                f"{DIARY_ANALYSIS_MISSING_TESTS}\n\n"
                f"ТЕСТЫ БЕЗ РЕЗУЛЬТАТА (укажи в «Зеркале» {min(2, len(missing_tests))} из них)\n{missing_tests_text}"
            )
        else:
            tests_context = (
                "Переданы результаты всех тестов актуального каталога приложения. "
                "Некоторые тесты из описания кластеров могут отсутствовать в каталоге. "
                "Дай полный разбор в пяти частях. Не добавляй в ответ упоминаний о недостающих тестах или предложений пройти тест."
            )
        event, reaction, addition = entry_text
        if follow_up:
            addition = follow_up["earlier_addition"]
        user_message = (
            f"Результаты всех пройденных тестов пользователя:\n{format_test_results(test_results)}"
            + (f"\n\nВопрос к дневнику: {journey['question']}" if journey.get("question") else "")
            + (f"\n\nВопрос дневника, на который отвечает пользователь: {journey['dialogue']}"
               if journey.get("dialogue") else "")
            + f"\n\n{format_diary_entry(event, reaction)}"
            + (f"\nДополнение (дописано позже): {addition}" if addition else "")
            + report_notes(journey)
        )
        system_prompt = "\n\n".join((
            DIARY_ANALYSIS_PROMPT,
            DIARY_ANALYSIS_OUTPUT_FORMAT,
            GENDER_NEUTRAL_RULE,
            "Не приписывай окружающим чувства или мотивы по тесту. То, что записано как план, "
            "может ещё не случиться. Время создания записи неизвестно. В «Зеркале» начни с наблюдения "
            "о конкретных словах автора. Сохраняй время и степень уверенности автора. Если человек переживает, "
            "что не успевает, не утверждай, что срок уже пропущен. Не проси оценивать состояние по шкале.",
            tests_context,
        ))
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ] + (_follow_up_messages(follow_up) if follow_up else [])
        check_prompt_size(*(message["content"] for message in messages))

        async with asyncio.timeout(120), httpx.AsyncClient(timeout=120.0) as client:
            ai_response = await client.post(
                ai_url,
                headers={"Authorization": f"Bearer {ai_token}", "Content-Type": "application/json"},
                json={"model": AI_MODEL, "max_tokens": 8192, "messages": messages},
            )
        if ai_response.status_code >= 400:
            logger.warning("Diary AI HTTP error: {}", ai_response.status_code)
            return None

        choice = (ai_response.json().get("choices") or [{}])[0]
        generated_text = ((choice.get("message") or {}).get("content") or "").strip()
        score_text, separator, explanation = generated_text.partition("===")
        score_text, explanation = score_text.strip().upper(), explanation.strip()
        if (choice.get("finish_reason") not in (None, "stop", "end_turn")
                or not separator or not any(c.isalpha() for c in explanation)):
            logger.warning("Diary AI returned an incomplete response")
            return None
        if score_text in {"НЕТ", "-1"}:
            score = NO_ANALYSIS_SCORE
        elif re.fullmatch(r"[0-9]{1,3}", score_text) and int(score_text) <= 100:
            score = int(score_text)
        else:
            logger.warning("Diary AI returned an invalid score")
            return None
        async with async_session() as db:
            entry = (await db.execute(query.with_for_update().execution_options(populate_existing=True))).scalars().first()
            if entry is None or (entry.event, entry.reaction, entry.addition) != entry_text:
                return None
            entry.portrait_match_score = score
            entry.portrait_match_explanation = explanation
            # Ответ становится виден одновременно с итоговым балансом.
            if score == NO_ANALYSIS_SCORE:
                await refund_charge(db, user_id, charged)
            else:
                await complete_charge(db, charged)
                db.add(ContentLog(user_id=user_id, kind="diary_answer"))
                await award(user_id, "diary_answer", session=db)
            await db.commit()
        return {"score": score, "explanation": explanation}
    except Exception as error:
        logger.warning("Diary analysis failed: {}", type(error).__name__)
        return None


@router.post("/api/analyze-reaction/{entry_id}")
async def analyze_reaction(
    entry_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    test_results = await load_analysis_test_results(session, user_id, require_all_categories=False)
    if not test_results:
        raise HTTPException(status_code=400, detail="Чтобы получить разбор записи, пройди любой тест.")
    entry = (await session.execute(select(DiaryEntry).where(
        DiaryEntry.id == entry_id, DiaryEntry.user_id == user_id,
    ))).scalars().first()
    if entry is None:
        raise HTTPException(404, "Запись не найдена.")
    check_prompt_size(format_test_results(test_results), entry.event, entry.reaction, entry.addition or "")
    task = await start_ai_job(session, user_id, "diary_answer", lambda charged: _analyze_reaction_bg(
        user_id, entry_id, test_results, charged,
    ))
    # Списание и запись результата завершаются даже после закрытия страницы.
    result = await asyncio.shield(task)
    if result is not None:
        return {"status": "success", "score": result["score"], "explanation": result["explanation"]}
    else:
        raise HTTPException(status_code=500, detail="Failed to analyze reaction")
