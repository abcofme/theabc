import time
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.api.common import run_in_background
from backend.api.limits import RequestLimits
from backend.api.routers import (
    admin, admin_gifts, auth, cabinet, chat_history, codex, dasha, diary, diary_modes, ember, friends, gifts, guide, invitations, mailings, new_year,
    pair_cards, payments, portrait, profile, referral, reports, tests, topic_chat, values,
)
from backend.performance import record_request
from settings import settings

app = FastAPI(title="TheABC Diary API")


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    if request.url.path == "/api/referral/withdraw":
        return JSONResponse({"detail": "Проверьте сумму и реквизиты для выплаты."}, status_code=422,
                            headers={"Cache-Control": "no-store"})
    return await request_validation_exception_handler(request, error)


# Разрешаем origin WEB_APP_URL для совместимости с уже открытыми версиями мини-аппа,
# которые обращаются к direct.<домен>. Новая версия использует API на домене страницы.
_web_app = urlsplit(settings.WEB_APP_URL)
app.add_middleware(RequestLimits)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"{_web_app.scheme}://{_web_app.netloc}"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=7200,
)


class TimingMiddleware:
    """Время каждого запроса по маршруту — для отчета о производительности (backend/performance.py).
    Чистый ASGI, а не BaseHTTPMiddleware: потоковые ответы ИИ идут как есть, а время считается до последнего байта"""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = time.perf_counter()
        status = 500

        async def send_with_status(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, send_with_status)
        finally:
            # Маршрут с шаблоном (/api/diary/{entry_id}), а не сам путь; health дергают пробы и мониторинг
            route = getattr(scope.get("route"), "path", None)
            if route and route != "/api/health" and not route.startswith("/magic/"):
                ms = (time.perf_counter() - started) * 1000
                run_in_background(record_request(f"{scope['method']} {route}", status, ms))


app.add_middleware(TimingMiddleware)
app.include_router(dasha.router)

# Фиксированный путь /diary/conversation должен совпасть до /diary/{entry_id}.
for module in (auth, profile, chat_history, diary_modes, topic_chat, diary, portrait, reports, tests, admin, admin_gifts, codex, mailings, friends,
               payments, gifts, referral, values, pair_cards, ember, guide, cabinet, invitations, new_year):
    dependencies = [Depends(ember.after_change)] if module in (tests, diary, values) else []
    app.include_router(module.router, dependencies=dependencies)
