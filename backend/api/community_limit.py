"""Ограничение создания приглашений и заявок, а также частоты сообщений."""
import hashlib

from fastapi import HTTPException, Request

from backend.redis_db import async_redis


async def limit(request: Request, action: str, max_per_ip: int, max_total: int, seconds: int):
    address = request.client.host if request.client else "unknown"
    key = f"community:rate:{action}:"
    async with async_redis.pipeline(transaction=True) as pipe:
        for scope in (hashlib.sha256(address.encode()).hexdigest(), "all"):
            pipe.incr(key + scope)
            pipe.expire(key + scope, seconds, nx=True)
        client, _, total, _ = await pipe.execute()
    if client > max_per_ip or total > max_total:
        raise HTTPException(429, "Слишком много запросов. Попробуй чуть позже.", headers={"Retry-After": str(seconds)})
