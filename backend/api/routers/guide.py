"""Подбор вопросов и проверка выбранного действия для одной записи."""
import asyncio
import hashlib
import json
import re
from datetime import date, datetime, timezone
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.analysis_results import has_test_result, load_analysis_test_results
from backend.database.models import Progress
from backend.database.patterns.result import result_for_points
from backend.diary_questions import diary_questions
from backend.api.ai_jobs import check_prompt_size
from backend.api.common import AI_MODEL, ai_endpoint, get_session
from backend.api.routers import diary
from backend.api.security import validate_twa_data
from backend.ember import reserve
from backend.redis_db import async_redis

router = APIRouter(prefix="/api/guide")
CONCERNS = ("стресс", "трудно уснуть", "мало сил", "повторяющиеся мысли")
TOPICS = ("", "переписка", "спор", "разговор", "сроки", "работа", "усталость", "решение", "сон", "самооценка")
NEXT_ACTIONS = ("Хочу повторить", "Попробую иначе", "Дам себе время")
OUTCOMES = ("Стало легче", "Без перемен", "Стало труднее", *NEXT_ACTIONS)


# Подменяем только восемь конкретных трактовок. Обе исходные шкалы и
# численный результат сохраняются, ярлык из каталога в заголовок не попадает.
READINGS = {
    "Магнетический лидер (Высокая уверенность + Высокая открытость)": (
        "Высокая уверенность и высокая открытость",
        "По ответам тебе может быть легко начать разговор, прямо высказать своё мнение и поделиться чувствами. "
        "Полезно замечать, в каком темпе другому человеку комфортно включаться в беседу.",
        "После своей мысли спроси «А как это для тебя?» и дай собеседнику время ответить.",
    ),
    "Настороженная тень (Низкая уверенность + Низкая открытость)": (
        "Низкая уверенность и низкая открытость",
        "По ответам тебе может требоваться время, чтобы освоиться, заговорить и решить, чем хочется поделиться. "
        "В знакомой обстановке это может даваться легче.",
        "Выбери спокойный разговор с близким человеком и начни с одной небольшой просьбы. Заметь, что помогло её произнести.",
    ),
    "Непреступная крепость (Высокая уверенность + Низкая открытость)": (
        "Высокая уверенность и низкая открытость",
        "По ответам тебе может быть легко обозначить позицию, а личные переживания чаще хочется оставить при себе. "
        "В разных разговорах тебе может подходить разная степень близости.",
        "В безопасном разговоре попробуй добавить к своему решению одну фразу о том, почему оно тебе важно.",
    ),
    "Уязвимый эмпат (Низкая уверенность + Высокая открытость)": (
        "Низкая уверенность и высокая открытость",
        "По ответам тебе может быть проще говорить о чувствах, чем отстаивать свои пожелания. "
        "В моменты несогласия бывает полезно заранее решить, что хочется донести.",
        "Перед разговором закончи две фразы «Я чувствую…» и «Мне бы хотелось…». Попробуй произнести их вместе.",
    ),
    "Замкнутый молчун (Низкая активность + Низкое внимание)": (
        "Низкая активность и низкое внимание",
        "По ответам в разговоре тебе бывает трудно и включиться в обсуждение, и удерживать нить беседы. "
        "Обрати внимание, как это меняется в зависимости от темы и запаса сил.",
        "Выбери одну деталь в рассказе собеседника и задай о ней короткий уточняющий вопрос.",
    ),
    "Идеальный собеседник (Высокая активность + Высокое внимание)": (
        "Высокая активность и высокое внимание",
        "По ответам ты часто включаешься в разговор и замечаешь детали в словах другого человека. "
        "Иногда может быть полезно уточнить, какого отклика он сейчас ждёт.",
        "Прежде чем поделиться своим опытом, спроси «Хочешь обсудить решение или тебе важнее, чтобы я выслушал?»",
    ),
    "Навязчивый оратор (Высокая активность + Низкое внимание)": (
        "Высокая активность и низкое внимание",
        "По ответам тебе может быть легко предлагать темы и развивать свои мысли. "
        "Когда уже хочется ответить, часть слов собеседника может ускользнуть.",
        "Перед ответом сделай паузу и коротко перескажи услышанное. Спроси, верно ли удалось понять главную мысль.",
    ),
    "Чуткий слушатель (Низкая активность + Высокое внимание)": (
        "Низкая активность и высокое внимание",
        "По ответам тебе может быть привычно внимательно следить за рассказом другого человека и реже брать слово. "
        "Иногда собственные мысли так и остаются невысказанными.",
        "В следующем разговоре откликнись на одну деталь и добавь «У меня есть мысль об этом. Поделиться?»",
    ),
}


def test_wording(text):
    if not text:
        return text
    # В анализе перед интерпретацией есть строка с баллами, в профиле её нет.
    header = re.match(r"^(?:Баллы?: [0-9]+\s+)?", text).group()
    body = text[len(header):].lstrip()
    for title, (scales, reading, advice) in READINGS.items():
        if body.startswith(title) and body[len(title):].lstrip().startswith(":"):
            return f"{header}{scales}\n\n{reading}\n\n**Что попробовать**\n\n{advice}"
    return text


class Interest(BaseModel):
    test_id: int = Field(gt=0, lt=2**31, strict=True)
    concern: int | None = Field(default=None, ge=0, le=3, strict=True)
    topic: int = Field(ge=0, lt=len(TOPICS), strict=True)


async def latest(session, owner, test_id):
    results = await load_analysis_test_results(session, owner, require_all_categories=False)
    for result in results:
        if result.test_id == test_id:
            return result
    raise HTTPException(409, "Выбери вопрос из нового результата.")


# Вопросы дневника просят вспомнить эпизод или действие. Само число
# допустимо, например «Что я могу сделать за 5 минут?».
RATING_QUESTION = re.compile(
    r"%|\b(?:шкал\w*|балл\w*|процент\w*|насколько|оцени\w*|уровень|степень|градаци\w*)\b"
    r"|\b(?:как сильно|в какой (?:мере|степени)|какую оценку|на сколько из)\b"
    r"|\b\d+\s*(?:[-‐‑–—−…/]|\.{2,}|до|из)\s*\d+\b(?!\s*(?:минут|час|секунд|дн))"
    r"|\bот (?:нуля|единицы|одного|одной) до (?:тр[её]х|пяти|семи|десяти|ста)\b"
    r"|\b(?:низк\w*|высок\w*|слаб\w*|сильн\w*|легче|хуже|лучше|труднее|меньше|больше)\b"
    r"\s*(?:[,/–—-]|или)\s*(?:средн\w*|умеренн\w*|без перемен|без изменений|так же|столько же|"
    r"высок\w*|низк\w*|сильн\w*|слаб\w*|труднее|легче|хуже|лучше|меньше|больше)\b",
    re.I,
)


def parse_questions(text):
    if not isinstance(text, (str, bytes)):
        return []
    try:
        if isinstance(text, str):
            text = text.strip().removeprefix("```json").removesuffix("```")
        questions = json.loads(text)
    except ValueError:
        return []
    if not isinstance(questions, list) or len(questions) != 4 or any(
        not isinstance(q, str) or not 12 <= len(q) <= 135 or not q.endswith("?")
        or q.count("?") != 1 or re.search(r"[<>{}\n]|диагноз|расстройств|https?:", q, re.I)
        or RATING_QUESTION.search(" ".join(q.split()))
        for q in questions
    ):
        return []
    return questions if len(set(questions)) == 4 else []


# Вопросы строятся только по уже выбранным меткам, без текста черновика.
SCENES = ("", "в переписке", "во время спора", "в разговоре", "при приближении срока",
          "на работе", "в моменты усталости", "при принятии решения", "перед сном", "в своей самооценке")
FEELINGS = ("когда испытываю стресс", "когда мне трудно уснуть", "когда у меня мало сил",
            "когда мысли ходят по кругу")
SCENE_WORDS = ("", "переписк|сообщени|чат", "спор|конфликт", "разговор|бесед", "срок|дедлайн",
               "работ", "устал", "решени|выбор", "сон|сном|засну", "самооцен")
FEELING_WORDS = ("стресс|напряж", "усну|засну|спать|бессон", "мало сил|нет сил|устал|энерги",
                 "по кругу|повторяющ|навязчив|снова и снова")


def contextual(data, rows):
    if data.concern is None and not data.topic:
        return rows
    if rows and (not data.topic or re.search(SCENE_WORDS[data.topic], rows[0], re.I)) and (
        data.concern is None or re.search(FEELING_WORDS[data.concern], rows[0], re.I)
    ):
        return rows
    scene = " " + SCENES[data.topic] if data.topic else ""
    feeling = ", " + FEELINGS[data.concern] if data.concern is not None else ""
    question = f"Что я замечаю{scene}{feeling}?"
    return [question, *[q for q in rows if q != question][-3:]]


async def bank_questions(session, owner, result):
    progress = await session.scalar(select(Progress).where(
        Progress.id == result.progress_id, Progress.user_id == owner, Progress.test_id == result.test_id,
    ))
    if not progress or not has_test_result(progress.hardcode_value, progress.value):
        raise HTTPException(409, "Выбери вопрос из нового результата.")
    match = None if progress.hardcode_value else await session.scalar(result_for_points(result.test_id, progress.value))
    return diary_questions(result.test_id, match)


async def _request(payload):
    url, token = ai_endpoint()
    if not url or not url.startswith("https://") or not token:
        raise HTTPException(503)
    check_prompt_size(*(message["content"] for message in payload["messages"]))
    async with httpx.AsyncClient(timeout=5, trust_env=False) as client:
        response = await client.post(url, json=payload, headers={"Authorization": f"Bearer {token}"})
        response.raise_for_status()
        return response.json()


@router.post("/questions")
async def questions(data: Interest, user=Depends(validate_twa_data), session=Depends(get_session)):
    # Только промахи кеша расходуют лимит подсказок. Платный разбор здесь не запускается.
    return await questions_for(data, user["id"], session, reserve, _request)


async def questions_for(data, owner, session, limit, ask):
    result = await latest(session, owner, data.test_id)
    key = hashlib.sha256(f"{result.progress_id}/{data.concern}/{data.topic}".encode()).hexdigest()
    slot = f"guide:{owner}:{result.progress_id}:{key}"
    cached = parse_questions(await async_redis.get(slot))
    if cached:
        return {"guide_key": key, "questions": cached}
    await limit(owner, "guide")
    # Отправляем только готовый результат и две метки. Черновик остаётся в браузере.
    concern = CONCERNS[data.concern] if data.concern is not None else "понять свой результат"
    messages = [
        {"role": "system", "content": (
            "Ты помогаешь вести личный дневник. Верни только JSON-массив из четырёх разных коротких "
            "вопросов на русском от первого лица, до 95 символов каждый, каждый заканчивается знаком вопроса. "
            "Первый о ситуации и теме запроса, второй о связи с результатом теста, третий о возможном исключении, "
            "четвёртый о небольшом действии. Простой язык без оценок и предположений о других людях. "
            "Спрашивай о конкретных событиях и поступках. Не проси измерять силу чувств, выбирать "
            "градации, ставить баллы или оценивать себя по шкале. "
            "Результат теста — гипотеза, не факт. Не ставь диагнозов, не выдумывай событий."
        )},
        {"role": "user", "content": json.dumps({
            "запрос": concern, "ситуация": TOPICS[data.topic] or concern,
            "тест": result.name, "результат": test_wording(result.text)[:1500],
        }, ensure_ascii=False)},
    ]
    try:
        async with asyncio.timeout(5):
            response = await ask({"model": AI_MODEL, "messages": messages, "max_tokens": 550})
            rows = parse_questions(response["choices"][0]["message"]["content"])
    except (TimeoutError, httpx.HTTPError, HTTPException, ValueError, TypeError, KeyError, IndexError):
        rows = []
    if not rows:
        if data.concern is None and not data.topic:
            return {"questions": []}  # В интерфейсе останутся четыре вопроса из результата.
        bank = await bank_questions(session, owner, result)
        rows = [*contextual(data, []), *bank[:3]]
    else:
        rows = contextual(data, rows)
    encoded = json.dumps(rows, ensure_ascii=False)
    if not await async_redis.set(slot, encoded, ex=604800, nx=True):
        # Одновременный запрос мог уже сохранить свой набор. Старые вопросы
        # со шкалами и повреждённый кеш заменяем проверенным набором.
        existing = parse_questions(await async_redis.get(slot))
        if existing:
            rows = existing
        else:
            await async_redis.set(slot, encoded, ex=604800)
    return {"guide_key": key, "questions": rows}


async def checked_question(session, owner, focus):
    test_id, key = focus.get("test_id"), focus.get("guide_key")
    if type(test_id) is not int or not isinstance(key, str) or not re.fullmatch("[0-9a-f]{64}", key):
        raise HTTPException(400, "Выбери вопрос из результата.")
    result = await latest(session, owner, test_id)
    saved = parse_questions(await async_redis.get(f"guide:{owner}:{result.progress_id}:{key}"))
    if focus.get("question") not in saved:
        raise HTTPException(409, "Выбери вопрос из нового результата.")
    return {"test_id": test_id, "question": focus["question"]}


class Step(diary.Reflection):
    action: Literal["take", "plan", "attempt", "finish", "defer"]
    concern: int | None = Field(default=None, ge=0, le=3)
    step: str = Field(default="", max_length=220)
    day: date | None = None
    outcome: str | None = Field(default=None, max_length=50)


def update_step(entry, data):
    current = dict(entry.journey or {})
    today = datetime.now(timezone.utc).date()
    local_day = data.day if data.day and abs((data.day - today).days) <= 1 else today
    if current.get("outcome") or (entry.portrait_match_score is not None and entry.portrait_match_score < 0):
        raise HTTPException(409, "Шаг уже закрыт или для этой записи нужно уточнение.")
    if data.action in {"take", "plan"}:
        if current.get("step"):
            raise HTTPException(409, "Здесь уже есть шаг. Открой его в дневнике.")
        choice = diary.suggested_step(entry) if data.action == "take" else {
            "step": data.step.strip(), "check": "Как тебе после шага?",
        }
        if not choice or not choice["step"]:
            raise HTTPException(409, "Выбери доступный шаг.")
        if data.action == "take":
            notes = {key: getattr(data, key) for key in ("fit", "wish", "energy", "note") if key in data.model_fields_set}
            if any(notes.values()):
                current.update(notes, reviewed=True)
        current.update(choice, planned=True, attempted=False)
        if data.concern is not None:
            current["concern"] = data.concern
    elif not current.get("step"):
        raise HTTPException(409, "Сначала прими задание.")
    elif data.action == "attempt":
        current["attempted"] = True
        current.setdefault("attempted_on", local_day.isoformat())
    elif data.action == "defer":
        for key in ("step", "check", "planned", "attempted", "attempted_on", "concern"):
            current.pop(key, None)
    elif current.get("attempted") and data.outcome in OUTCOMES:
        current["outcome"] = data.outcome
        current["finished_on"] = max(current.get("attempted_on", ""), local_day.isoformat())
    else:
        raise HTTPException(409, "Сначала отметь попытку и выбери итог.")
    return current


@router.post("/step/{entry_id}")
async def step(entry_id: int, data: Step, user=Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    entry = await diary._entry_for_addition(session, user["id"], entry_id)
    if data.version != entry.updated_at.isoformat():
        raise HTTPException(409, "Запись обновилась. Проверь шаг ещё раз.")
    if diary.has_active_ai_job(user["id"]):
        raise HTTPException(409, "Дождись ответа дневника и повтори.")
    entry.journey = update_step(entry, data)
    await session.commit()
    await session.refresh(entry)
    return diary._serialize_diary_entry(entry)
