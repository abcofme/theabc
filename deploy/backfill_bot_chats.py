"""После миграции d1e2f3a4b5c6 один раз запустить python -m deploy.backfill_bot_chats в контейнере бота."""
import asyncio
from datetime import datetime

from sqlalchemy import select, update

from backend.database import async_session
from backend.database.models import User
from backend.redis_db import async_redis
from backend.redis_db.context import CONTEXT_KEY

# До aa38ebc Telegram-профиль создавался только через бота. Позже для
# подтверждения чата используем сохранённый контекст диалога в Redis.
DIRECT_APP_SIGNUP = datetime(2026, 11, 15)


async def backfill(session, redis):
    pending = select(User.id, User.created_at).where(User.id > 0, User.has_started_bot.is_(False))
    confirmed = []
    async for user_id, created_at in await session.stream(pending):
        if created_at < DIRECT_APP_SIGNUP or await redis.exists(f"{CONTEXT_KEY}:{user_id}"):
            confirmed.append(user_id)
    if not confirmed:
        return 0
    result = await session.execute(
        update(User).where(User.id.in_(confirmed), User.has_started_bot.is_(False))
        .values(has_started_bot=True, updated_at=User.updated_at)
    )
    return result.rowcount


async def main():
    async with async_redis, async_session.begin() as session:
        count = await backfill(session, async_redis)
    print(f"Восстановлено чатов с ботом: {count}")


if __name__ == "__main__":
    asyncio.run(main())
