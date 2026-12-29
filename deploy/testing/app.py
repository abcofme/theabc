"""Полигон с раздельными временными профилями. Запускается только отдельным проектом Compose."""
import asyncio
import json
import os
import secrets
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.limits import RequestLimits
from backend.api.routers import auth, diary, friends, portrait, profile, reports, tests
from backend.api.security import require_same_origin, validate_twa_data
from backend.database.models import BehavioralReport, ContentLog, DiaryEntry
from backend.ember import EmberRequest
from deploy.testing import guests
from deploy.testing.campfire import CampRequest
from deploy.testing.ember import analyze, fireside, schedule
from deploy.testing.invitations import invitation_router
from deploy.testing.pair_cards import card_lifespan, pair_cards_router
from backend.api.routers.values import router as values_router
from settings import settings

if (
    settings.POSTGRES_HOST != "test-db" or settings.POSTGRES_DB != "theabc_test"
    or settings.REDIS_HOST != "test-redis" or settings.yookassa_configured
    or settings.TIMEWEB_AI_URL != "http://127.0.0.1:8000/fixtures"
):
    raise RuntimeError("Для тестового приложения нужны отдельные службы")

# Порядок задаётся при создании стенда. Имена и хеши паролей не входят в сборку.
accounts = json.loads(os.environ["TEST_ACCOUNTS"])
if not accounts or any(type(a["id"]) is not int or not -(2**53) < a["id"] < -1 for a in accounts.values()):
    raise RuntimeError("Не настроены тестовые учётные записи")
account_ids = frozenset(a["id"] for a in accounts.values())
if len(account_ids) != len(accounts):
    raise RuntimeError("Для каждого логина нужен отдельный профиль")

# На стенде ai_endpoint() и обработчик примеров работают в одном процессе.
# Адрес клиента может прийти через прокси, поэтому проверяем и одноразовый для запуска ключ.
settings.TIMEWEB_AI_TOKEN = secrets.token_urlsafe(32)


@asynccontextmanager
async def lifespan(app):
    async with card_lifespan(app), guests.guest_lifespan(account_ids):
        yield


async def stand_user(request: Request, session: AsyncSession = Depends(get_session)):
    # Только cookie этого стенда. Telegram initData в открытом полигоне не принимаем.
    user = await validate_twa_data(request, auth_header=None, session=session)
    if user["id"] not in account_ids:
        if not await guests.active(session, user["id"]):
            raise HTTPException(401, "Время гостевого доступа истекло")
        await session.commit()
        user["auth_provider"] = "guest"
        if request.method == "POST" and request.url.path.rstrip("/") == "/api/diary/transcribe":
            await guests.limit(request, "voice", 5, 15, 60)
    return user


app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, lifespan=lifespan)
app.dependency_overrides[validate_twa_data] = stand_user
app.state.test_dialogue = True
diary.MAX_ACTIVE_DICTATIONS = 1
app.add_middleware(RequestLimits)
app.include_router(values_router)
app.include_router(invitation_router(a["id"] for a in accounts.values()))
# stand_user проверяет доступ для гостей и постоянных профилей. Для карточек
# дополнительно требуется подтверждённая дружба с участием текущего профиля.
app.include_router(pair_cards_router(None))


def browser_result(result):
    provider = "password" if result["user"]["id"] in account_ids else "guest"
    result["user"].update(auth_provider=provider, avatar_kind="logo")
    return result


@app.post("/api/auth/password", dependencies=[Depends(require_same_origin)])
async def login(req: auth.PasswordLogin, request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    # Даже для неизвестного имени проверяем хеш и учитываем попытку в общем лимите.
    name = req.username if req.username in accounts else next(iter(accounts))
    account = accounts[name]
    return browser_result(await auth.password_session(
        req, request, response, session, login=name, password_hash=account["hash"], user_id=account["id"],
    ))


@app.get("/api/auth/session")
async def session_info(request: Request, session: AsyncSession = Depends(get_session)):
    result = await auth.browser_session(request, session)
    uid = result["user"]["id"]
    if uid not in account_ids and not await guests.active(session, uid):
        raise HTTPException(401, "Время гостевого доступа истекло")
    return browser_result(result)


@app.post("/api/auth/guest", dependencies=[Depends(require_same_origin)])
async def guest_login(request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    # Повторный запуск в той же вкладке не должен сбрасывать дневник или менять тестера.
    try:
        return await session_info(request, session)
    except HTTPException as error:
        if error.status_code != 401:
            raise
    return browser_result(await guests.open_guest(request, response, session, account_ids))


app.post("/api/auth/logout", dependencies=[Depends(require_same_origin)])(auth.logout)


async def after_change(request: Request, user_data: dict = Depends(validate_twa_data)):
    # После успешной записи в БД. Ожидание модели не блокирует HTTP-ответ.
    yield
    if request.method not in {"POST", "PATCH", "DELETE"} or request.url.path.endswith(("/transcribe", "/rating")):
        return
    if user_data["id"] in account_ids:
        schedule(user_data["id"], request.headers.get("X-ABC-Ember-Day"))


# Нет платежей, администрирования, Telegram-входа, рассылок и заявок на вывод.
for module in (profile, tests, diary, reports, portrait, friends):
    app.include_router(module.router, dependencies=[Depends(after_change)] if module in (diary, tests) else [])


@app.get("/api/test-profile")
async def test_profile(
    request: Request,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    user_id = user_data["id"]
    result = await profile.get_profile(user_data=user_data, session=session)

    # Момент ответа остаётся в журнале после удаления записи. Уточнения и отказ от
    # разбора туда не попадают. Для остальных действий учитываем текущее состояние.
    first_answer = select(func.min(ContentLog.created_at)).where(
        ContentLog.user_id == user_id, ContentLog.kind == "diary_answer",
    ).scalar_subquery()
    has_report = select(BehavioralReport.id).where(BehavioralReport.user_id == user_id).exists()
    step = DiaryEntry.journey["step"].as_string().is_not(None)
    outcome = DiaryEntry.journey["outcome"].as_string().is_not(None)
    row = (await session.execute(
        select(
            first_answer.label("first_answer_at"),
            (func.count() > 0).label("has_entry"),
            (func.count().filter(step) > 0).label("has_step"),
            (func.count().filter(outcome) > 0).label("has_outcome"),
            has_report.label("has_report"),
            (func.count().filter(step, ~outcome, DiaryEntry.portrait_match_score >= 0) > 0).label("pending_step"),
        ).select_from(DiaryEntry).where(DiaryEntry.user_id == user_id)
    )).mappings().one()
    first_at = row["first_answer_at"]
    result["intro"] = {**row, "first_answer_at": first_at.isoformat() + "Z" if first_at else None}
    if user_id in account_ids and row["has_entry"]:
        schedule(user_id, request.headers.get("X-ABC-Ember-Day"))
    return result


@app.post("/api/ember/links", dependencies=[Depends(require_same_origin)])
async def ember_links(
    req: EmberRequest, user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session),
):
    user_id = user_data["id"]
    if user_id not in account_ids:
        if not req.enabled:
            return {"status": "disabled", "cards": []}
        return await guests.sample_links(user_id, req.today, session)
    return await analyze(user_id, req)


@app.post("/api/campfire", dependencies=[Depends(require_same_origin)])
async def campfire_answer(req: CampRequest, user_data: dict = Depends(validate_twa_data)):
    if user_data["id"] not in account_ids:
        replies = (
            "Какой момент сегодня тебе хочется запомнить?",
            "Что в этом моменте оказалось для тебя важным?",
            "Что из этого хочется взять с собой в завтрашний день?",
        )
        return {"reply": replies[min(len(req.history), 2)], "summary": req.words[:600]}
    return await fireside(user_data["id"], req)


@app.post("/fixtures/chat/completions")
async def example_answer(request: Request):
    # Обрабатывает только внутренние вызовы приложения. Текст пользователя не пересылается.
    if not request.client or request.client.host != "127.0.0.1" or not secrets.compare_digest(
        request.headers.get("authorization", "").encode(), f"Bearer {settings.TIMEWEB_AI_TOKEN}".encode(),
    ):
        raise HTTPException(404)
    messages = (await request.json())["messages"]
    prompt = messages[0]["content"]
    if prompt.startswith(diary.DIARY_ANALYSIS_PROMPT):
        # У локального примера тоже есть время на ответ. Клиент показывает анимацию,
        # пока ждёт тот же запрос, без отдельной задержки уже готового ответа.
        await asyncio.sleep(2)
        answer = (
            "75\n===\n## Зеркало\n\n"
            "**Это пример ответа.** На тестовом стенде я не анализирую твою запись.\n\n"
            "## Мои предположения\n\n"
            "- **Возможно,** короткая пауза поможет заметить, какая мысль сейчас важнее.\n\n"
            "## Что можно дополнить\n\nЧто для тебя в этот момент было важнее всего?\n\n"
            "## Могу предложить попробовать\n\n**Сделай короткую паузу и запиши одну мысль.**\n\n"
            "## Что проверить после\n\n*Что изменилось после паузы?*"
        )
    elif prompt.startswith(portrait.PORTRAIT_PROMPT):
        answer = json.dumps({"lead": "Пример раздела портрета", "interpretation": "Здесь появится описание по результатам тестов."})
    elif prompt.startswith(friends.COMPATIBILITY_PROMPTS["partner"]):
        answer = (
            "**Пример партнёрской совместимости.** Для одного забота — провести вечер вместе, "
            "для другого — взять на себя дела и дать любимому человеку передохнуть.\n\n"
            "## Как вы проявляете любовь\n\nОдин из вас предлагает прогуляться, второй готовит ужин. "
            "Так вы оба стараетесь сделать вечер приятнее.\n\n"
            "## Где легко разминуться\n\nЖелание побыть наедине можно принять за холодность. "
            "Расскажите, когда вам хочется тишины, а когда — объятий.\n\n"
            "## Что попробовать вместе\n\nПо очереди закончите фразу «Я особенно чувствую твою заботу, когда…». "
            "Выберите по одному маленькому жесту на завтра."
        )
    elif any(prompt.startswith(text) for text in friends.COMPATIBILITY_PROMPTS.values()):
        answer = (
            "**Пример совместимости.** Представьте, что после трудного дня один из вас ищет поддержки, "
            "а другой сразу предлагает решение.\n\n"
            "## В чём вы дополняете друг друга\n\nОдин замечает настроение, второй быстро находит выход. "
            "Вместе можно и выговориться, и выбрать, что делать дальше.\n\n"
            "## К чему нужно быть терпеливыми\n\nСовет в первые минуты может прозвучать как критика, "
            "даже если за ним стоит забота.\n\n"
            "## Возможные общие цели\n\nПопробуйте выделять десять минут вечером на разговор без телефонов.\n\n"
            "## Как восстанавливать отношения\n\nНачните с вопроса «Тебе сейчас хочется, чтобы я выслушал, "
            "или подумаем вместе, как решить проблему?»"
        )
    else:
        answer = (
            "## Пример отчёта\nЭто демонстрационный текст для проверки оформления и истории отчётов. "
            "На тестовом стенде отчёты демонстрационные.\n\n"
            "## Что можно проверить\nОткрой отчёт ещё раз и проверь, что он появился в истории."
        )
    return {"choices": [{"message": {"role": "assistant", "content": answer}, "finish_reason": "stop"}]}


app.mount("/", StaticFiles(directory="/srv/ui", html=True))
