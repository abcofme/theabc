"""Одна заявка на Telegram ID. Выбор победителя не изменяет подписки."""
import secrets
from datetime import datetime, timezone

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert

from backend.database.models import NewYearEntry, NewYearResult

# 22:30 и 19:00 по Москве.
START = datetime(2026, 12, 31, 19, 30, tzinfo=timezone.utc)
DRAW = datetime(2027, 1, 7, 16, tzinfo=timezone.utc)


def phase(now):
    if now < START:
        return "early"
    return "open" if now < DRAW else "closed"


async def enter(session, user_id, toy):
    # Параллельные сохранения совместимы между собой. Выбор дождётся завершения каждого.
    await session.execute(text("SELECT pg_advisory_xact_lock_shared(20270107, 1)"))
    if phase(datetime.now(timezone.utc)) != "open":
        return False
    await session.execute(
        insert(NewYearEntry).values(user_id=user_id, toy=toy)
        .on_conflict_do_update(index_elements=[NewYearEntry.user_id], set_={"toy": toy})
    )
    return True


async def draw(session):
    if datetime.now(timezone.utc) < DRAW:
        return None
    await session.execute(text("SELECT pg_advisory_xact_lock(20270107, 1)"))
    result = await session.get(NewYearResult, 1)
    if result is None:
        ids = (await session.scalars(select(NewYearEntry.user_id))).all()
        result = NewYearResult(id=1, winner_id=secrets.choice(ids) if ids else None)
        session.add(result)
        await session.flush()
    return result
