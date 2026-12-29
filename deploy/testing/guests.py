"""Пустой профиль браузера с обычной сессией Азбуки."""
import hashlib
import secrets

from fastapi import HTTPException, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.routers import auth
from backend.database.models import User
from backend.redis_db import async_redis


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


async def open_guest(request: Request, response: Response, session: AsyncSession):
    await limit(request, "open", 30, 180, 60)
    # Отдельный диапазон браузерных идентификаторов, представимых в JavaScript.
    user_id = -secrets.randbelow(2**52) - 2**52
    if await session.get(User, user_id) is not None:
        raise HTTPException(503, "Попробуй открыть дневник ещё раз.")
    user = User(id=user_id, tg_first_name=None, diary_reminders=False, admin=False)
    session.add(user)
    await session.commit()
    return await auth._open_session(request, response, user)
