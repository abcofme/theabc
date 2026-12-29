"""Временные профили только для /test/. Отдельная сессия и данные для каждого браузера."""
import asyncio
import hashlib
import secrets
from contextlib import asynccontextmanager, suppress
from datetime import date, datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response
from loguru import logger
from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, MetaData, Table, delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.routers import auth
from backend.database import async_session, engine
from backend.database.models import DiaryEntry, PortraitLog, Progress, ProgressLog, User
from backend.redis_db import async_redis
from deploy.testing.guest_data import GUEST_EVENTS, GUEST_INSIGHT, seed_guest

GUEST_TTL = 24 * 60 * 60
# Список для уборки отдельный. Ни имя, ни знак ID не означают, что профиль можно удалить.
guests = Table(
    "test_guests", MetaData(),
    Column("user_id", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), primary_key=True),
    Column("expires_at", DateTime(timezone=True), nullable=False, index=True),
)


def local_day(request: Request) -> date:
    now = datetime.now(timezone.utc).date()
    try:
        day = date.fromisoformat(request.headers.get("X-ABC-Ember-Day", ""))
    except ValueError:
        return now
    return day if abs((day - now).days) <= 1 else now


async def limit(request: Request, action: str, max_per_ip: int, max_total: int, seconds: int):
    address = request.client.host if request.client else "unknown"
    key = f"test:guest:{action}:"
    async with async_redis.pipeline(transaction=True) as pipe:
        for scope in (hashlib.sha256(address.encode()).hexdigest(), "all"):
            pipe.incr(key + scope)
            pipe.expire(key + scope, seconds, nx=True)
        client, _, total, _ = await pipe.execute()
    if client > max_per_ip or total > max_total:
        raise HTTPException(429, "На полигоне много гостей. Попробуй чуть позже.", headers={"Retry-After": str(seconds)})


async def active(session: AsyncSession, user_id: int) -> bool:
    return await session.scalar(select(guests.c.user_id).where(
        guests.c.user_id == user_id, guests.c.expires_at > datetime.now(timezone.utc),
    )) is not None


async def open_guest(request: Request, response: Response, session: AsyncSession, reserved: frozenset[int]):
    await limit(request, "open", 30, 180, 60)
    # Отрицательный ID, точно представимый в JS. Идентификатор для localStorage
    # не переиспользуем при следующем входе, даже после удаления старой сессии.
    user_id = -secrets.randbelow(2**52) - 2**52
    if user_id in reserved or await session.get(User, user_id) is not None:
        raise HTTPException(503, "Попробуй открыть полигон ещё раз.")
    # При обычном входе начинаем с первой собственной записи. Старые ссылки
    # на отдельные макеты по-прежнему открываются с примерами Саши.
    if request.headers.get("X-ABC-Start") == "journey":
        user = User(id=user_id, tg_first_name="Саша", balance=300, diary_reminders=False,
                    admin=False, first_opened_at=datetime.utcnow())
        session.add(user)
        await session.flush()
    else:
        user = await seed_guest(session, user_id, local_day(request))
    await session.execute(guests.insert().values(
        user_id=user_id, expires_at=datetime.now(timezone.utc) + timedelta(seconds=GUEST_TTL),
    ))
    await session.commit()
    return await auth._open_session(request, response, user, ttl=GUEST_TTL)


async def cleanup(session: AsyncSession, reserved: frozenset[int]) -> int:
    expired = (await session.scalars(
        select(guests.c.user_id).where(
            guests.c.expires_at <= datetime.now(timezone.utc), guests.c.user_id.not_in(reserved),
        ).order_by(guests.c.expires_at).limit(100).with_for_update(skip_locked=True)
    )).all()
    if expired:
        # У этих трёх таблиц нет ON DELETE CASCADE. Остальное удаляет PostgreSQL.
        for model in (Progress, ProgressLog, PortraitLog):
            await session.execute(delete(model).where(model.user_id.in_(expired)))
        await session.execute(delete(User).where(User.id.in_(expired)))
    return len(expired)


@asynccontextmanager
async def guest_lifespan(reserved: frozenset[int]):
    async with engine.begin() as conn:
        await conn.run_sync(guests.metadata.create_all)

    async def sweep():
        while True:
            try:
                async with async_session.begin() as session:
                    removed = await cleanup(session, reserved)
                if removed == 100:
                    continue
            except Exception:
                logger.warning("Не удалось очистить истёкшие гостевые профили полигона")
            await asyncio.sleep(600)

    task = asyncio.create_task(sweep())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


async def sample_links(user_id: int, today: date, session: AsyncSession) -> dict:
    entries = (await session.execute(select(DiaryEntry.event, DiaryEntry.id).where(
        DiaryEntry.user_id == user_id, DiaryEntry.event.in_(GUEST_EVENTS),
        DiaryEntry.date.between(today - timedelta(days=6), today),
    ))).all()
    matches = {event: entry_id for event, entry_id in entries}
    if not all(event in matches for event in GUEST_EVENTS):
        return {"status": "ready", "cards": []}
    return {"status": "ready", "cards": [{
        "id": "guest-studio", "entryIds": [matches[event] for event in GUEST_EVENTS],
        "title": "Как оставить время на своё?", "context": GUEST_INSIGHT,
        "question": "Сколько времени тебе хочется оставить для своих планов в следующий раз?",
    }]}
