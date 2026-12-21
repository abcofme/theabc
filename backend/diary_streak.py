"""Серии учитывают, когда пользователь писал, даже если он выбрал в календаре другую дату."""
from datetime import UTC, date, datetime, timedelta, tzinfo

from pytz import UnknownTimeZoneError, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app_activity import APP_TIMEZONE
from backend.bonuses import award
from backend.database.models import Bonus, DiaryEntry
from backend.pricing import STREAK_DAYS


def _zone(name: str | None) -> tzinfo:
    if isinstance(name, str):
        try:
            return timezone(name)
        except UnknownTimeZoneError:
            pass
    return APP_TIMEZONE


def _local_day(created_at: datetime, zone: tzinfo) -> date:
    return created_at.replace(tzinfo=UTC).astimezone(zone).date()


async def _writing_days(
    session: AsyncSession, user_id: int, zone: tzinfo, *, since: datetime | None = None,
) -> set[date]:
    query = select(DiaryEntry.created_at).where(DiaryEntry.user_id == user_id)
    if since is not None:
        query = query.where(DiaryEntry.created_at >= since)
    return {_local_day(when, zone) for when in (await session.execute(query)).scalars()}


def _streaks(days: set[date], today: date) -> dict:
    best = run = 0
    prev = None
    for day in sorted(days):
        if day > today:
            break
        run = run + 1 if prev and (day - prev).days == 1 else 1
        best = max(best, run)
        prev = day
    # Вчерашняя серия остаётся активной до конца сегодняшнего дня.
    active = run if prev and (today - prev).days <= 1 else 0
    return {"streak": active, "best_streak": best, "streak_today": today in days}


async def diary_streaks(session: AsyncSession, user_id: int, today: date, zone_name: str | None) -> dict:
    if zone_name is None:
        # Старые клиенты показывают серию по календарю событий. На начисления это не влияет.
        query = select(DiaryEntry.date).distinct().where(DiaryEntry.user_id == user_id, DiaryEntry.date <= today)
        days = set((await session.execute(query)).scalars())
    else:
        days = await _writing_days(session, user_id, _zone(zone_name))
    return _streaks(days, today)


async def award_diary_streak(session: AsyncSession, user_id: int, created_at: datetime, zone_name: str | None):
    if not STREAK_DAYS:
        return
    zone = _zone(zone_name)
    # Для наград достаточно последнего отрезка серии с запасом на перевод часов.
    since = created_at - timedelta(days=max(STREAK_DAYS.values()) + 1)
    days = await _writing_days(session, user_id, zone, since=since)
    current = _streaks(days, _local_day(created_at, zone))["streak"]
    reached = [kind for kind, threshold in STREAK_DAYS.items() if current >= threshold]
    if reached:
        earned = set(await session.scalars(select(Bonus.kind).where(Bonus.user_id == user_id, Bonus.kind.in_(reached))))
        for kind in reached:
            if kind not in earned:
                await award(user_id, kind, session=session)
