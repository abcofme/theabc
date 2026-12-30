"""Гости полигона и отдельные профили для повторного знакомства."""
import hashlib
import secrets
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.routers import auth
from backend.api.security import require_same_origin, validate_browser_session
from backend.database.models import User
from backend.redis_db import async_redis
from backend.web_auth import SESSION_COOKIE

router = APIRouter(prefix="/api/auth")
RUN_HEADER = "X-ABC-First-Run"
RUN_TTL = 7 * 24 * 60 * 60


async def limit(request: Request, action: str, max_per_ip: int, max_total: int, seconds: int):
    address = request.client.host if request.client else "unknown"
    key = f"test:guest:{action}:"
    async with async_redis.pipeline(transaction=True) as pipe:
        for scope in (hashlib.sha256(address.encode()).hexdigest(), "all"):
            pipe.incr(key + scope)
            pipe.expire(key + scope, seconds, nx=True)
        client, _, total, _ = await pipe.execute()
    if client > max_per_ip or total > max_total:
        raise HTTPException(429, "Слишком много запросов. Попробуй чуть позже.", headers={"Retry-After": str(seconds)})


async def _empty_profile(session: AsyncSession) -> User:
    # Отдельный диапазон браузерных идентификаторов, представимых в JavaScript.
    user_id = -secrets.randbelow(2**52) - 2**52
    if await session.get(User, user_id) is not None:
        raise HTTPException(503, "Попробуй открыть дневник ещё раз.")
    user = User(id=user_id, tg_first_name=None, diary_reminders=False, admin=False)
    session.add(user)
    await session.commit()
    return user


def browser_user(user):
    user.update(auth_provider="browser", avatar_kind="logo")
    return user


def _run_key(request: Request, run_id: str) -> str:
    # Идентификатора из вкладки недостаточно без исходной HttpOnly cookie.
    token = request.cookies.get(SESSION_COOKIE, "")
    return "test:first-run:" + hashlib.sha256(f"{token}:{run_id}".encode()).hexdigest()


async def _current_user(request: Request, session: AsyncSession, *, restoring=False):
    runs = request.headers.getlist(RUN_HEADER)
    if runs:
        run_user_id = await async_redis.get(_run_key(request, runs[0])) if len(runs) == 1 else None
        if not run_user_id:
            raise HTTPException(401, "Путь новичка больше недоступен.")
        # Проверяем срок и отзыв исходной сессии, блокировку и CSRF при записи.
        await validate_browser_session(request, session)
        user = await session.get(User, int(run_user_id))
        await session.commit()
        if user is None or user.banned:
            raise HTTPException(401, "Путь новичка больше недоступен.")
        data = auth.browser_user_data(user)
    else:
        data = await validate_browser_session(request, session)
    # При загрузке вкладка ещё не знает своего id. Для обычных запросов он обязателен.
    account = request.headers.get("x-abc-account")
    if (not restoring or (runs and account is not None)) and account != str(data["id"]):
        raise HTTPException(401, "Аккаунт в браузере изменился")
    return browser_user(data)


async def stand_user(request: Request, session: AsyncSession = Depends(get_session)):
    user = await _current_user(request, session)
    if request.method == "POST" and request.url.path.rstrip("/") == "/api/diary/transcribe":
        await limit(request, "voice", 5, 15, 60)
    return user


@router.get("/session")
async def session_info(request: Request, session: AsyncSession = Depends(get_session)):
    return {"status": "ok", "user": await _current_user(request, session, restoring=True)}


@router.post("/guest", dependencies=[Depends(require_same_origin)])
async def guest_login(request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    try:
        return await session_info(request, session)
    except HTTPException as error:
        if error.status_code != 401 or RUN_HEADER in request.headers:
            raise
    await limit(request, "open", 30, 180, 60)
    result = await auth._open_session(request, response, await _empty_profile(session))
    browser_user(result["user"])
    return result


@router.post("/first-run", dependencies=[Depends(require_same_origin), Depends(stand_user)])
async def first_run(request: Request, session: AsyncSession = Depends(get_session)):
    await limit(request, "first-run", 10, 90, 60)
    user = await _empty_profile(session)
    run_id = str(uuid4())
    await async_redis.set(_run_key(request, run_id), user.id, ex=RUN_TTL)
    return {"run_id": run_id, "user": browser_user(auth.browser_user_data(user))}


@router.post("/logout", dependencies=[Depends(require_same_origin)])
async def logout(request: Request, response: Response):
    if RUN_HEADER in request.headers:
        raise HTTPException(401, "Заверши путь новичка в этой вкладке.")
    return await auth.logout(request, response)
