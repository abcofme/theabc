"""Закрытая копия приложения. Запускается только отдельным проектом Compose."""
import json
import os

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.limits import RequestLimits
from backend.api.routers import auth, diary, friends, portrait, profile, reports, tests
from backend.api.security import require_same_origin
from settings import settings

if (
    settings.POSTGRES_HOST != "test-db" or settings.POSTGRES_DB != "theabc_test"
    or settings.REDIS_HOST != "test-redis" or settings.yookassa_configured
    or settings.TIMEWEB_AI_URL != "http://127.0.0.1:8000/fixtures"
):
    raise RuntimeError("Для тестового приложения нужны отдельные службы")

# Порядок задаётся при создании стенда. Имена и хеши паролей не входят в сборку.
accounts = json.loads(os.environ["TEST_ACCOUNTS"])
if not accounts or any(type(a["id"]) is not int or a["id"] >= -1 for a in accounts.values()):
    raise RuntimeError("Не настроены тестовые учётные записи")
if len({a["id"] for a in accounts.values()}) != len(accounts):
    raise RuntimeError("Для каждого логина нужен отдельный профиль")

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
app.add_middleware(RequestLimits)


def browser_result(result):
    result["user"].update(auth_provider="password", avatar_kind="logo")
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
    return browser_result(await auth.browser_session(request, session))


app.post("/api/auth/logout", dependencies=[Depends(require_same_origin)])(auth.logout)

# Нет платежей, администрирования, Telegram-входа, рассылок и заявок на вывод.
for module in (profile, tests, diary, reports, portrait, friends):
    app.include_router(module.router)


@app.post("/fixtures/chat/completions")
async def example_answer(request: Request):
    # Обрабатывает только внутренние вызовы приложения. Текст пользователя не пересылается.
    if request.client.host != "127.0.0.1":
        raise HTTPException(404)
    messages = (await request.json())["messages"]
    prompt = messages[0]["content"]
    if prompt.startswith(diary.DIARY_ANALYSIS_PROMPT):
        answer = (
            "75\n===\n## Пример ответа дневника\n"
            "Это тестовая запись. Можно отметить, что откликается, и проверить, как сохраняется шаг.\n\n"
            "## Могу предложить попробовать\n**Сделай короткую паузу и запиши одну мысль.**\n\n"
            "## Что проверить после\n*Что изменилось после паузы?*"
        )
    elif prompt.startswith(portrait.PORTRAIT_PROMPT):
        answer = json.dumps({"lead": "Пример раздела портрета", "interpretation": "Здесь появится описание по результатам тестов."})
    else:
        answer = (
            "## Пример отчёта\nЭто демонстрационный текст для проверки оформления и истории отчётов. "
            "На тестовом стенде записи не отправляются на анализ.\n\n"
            "## Что можно проверить\nОткрой отчёт ещё раз и проверь, что он появился в истории."
        )
    return {"choices": [{"message": {"role": "assistant", "content": answer}, "finish_reason": "stop"}]}


app.mount("/", StaticFiles(directory="/srv/ui", html=True))
