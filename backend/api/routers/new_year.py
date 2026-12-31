from datetime import datetime, timezone
from typing import Literal

from aiogram.exceptions import TelegramAPIError
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict
from redis.exceptions import RedisError

from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.database.models import NewYearEntry, NewYearResult, User
from backend.new_year import enter, phase
from settings import settings
from backend.api.security import validate_twa_data
from backend.redis_db import async_redis
from backend.telegram.new_year import INVITATION, LIVE_INVITATION, PHOTO_KEY, PREVIEW, friend_card, friend_link

router = APIRouter(prefix="/api/new-year")
# Только данные примерки. Не участвуют в выдаче подписок и удаляются автоматически.
PREVIEW_TTL = 30 * 24 * 60 * 60


class Ornament(BaseModel):
    model_config = ConfigDict(extra="forbid")
    toy: Literal["cookie", "rabbit", "mitten", "orange", "snowman"]


def owner(response: Response, user: dict = Depends(validate_twa_data)) -> int:
    response.headers["Cache-Control"] = "private, no-store"
    if user["id"] <= 0:
        raise HTTPException(403, "Открой ёлку в Telegram.")
    return user["id"]


@router.get("/preview")
async def my_tree(user_id: int = Depends(owner)):
    try:
        toy = await async_redis.get(f"{PREVIEW}:toy:{user_id}")
    except RedisError:
        raise HTTPException(503, "Не удалось загрузить ёлку. Попробуй ещё раз.") from None
    return {"toy": toy.decode() if toy else None, "link": friend_link(), "invitation": INVITATION}


@router.put("/preview")
async def decorate(choice: Ornament, user_id: int = Depends(owner)):
    # Повторный клик или смена игрушки перезаписывает один ключ владельца.
    try:
        await async_redis.set(f"{PREVIEW}:toy:{user_id}", choice.toy, ex=PREVIEW_TTL)
    except RedisError:
        raise HTTPException(503, "Не удалось повесить игрушку. Попробуй ещё раз.") from None
    return choice


@router.post("/preview/invitation")
async def prepare_invitation(user_id: int = Depends(owner)):
    return await prepare(user_id, live=False)


@router.get("/2027")
async def current_entry(user_id: int = Depends(owner), session: AsyncSession = Depends(get_session)):
    entry = await session.get(NewYearEntry, user_id)
    data = {"toy": entry.toy if entry else None, "link": friend_link(live=True),
            "invitation": LIVE_INVITATION, "phase": phase(datetime.now(timezone.utc))}
    if data["phase"] == "closed" and user_id == settings.CODEX_ACCOUNTS.get("ingenfrid"):
        result = await session.get(NewYearResult, 1)
        if result and result.winner_id:
            winner = await session.get(User, result.winner_id)
            data["winner"] = {"id": result.winner_id, "username": winner.username if winner else None}
    return data


@router.put("/2027")
async def submit_entry(choice: Ornament, user_id: int = Depends(owner), session: AsyncSession = Depends(get_session)):
    if not await enter(session, user_id, choice.toy):
        raise HTTPException(409, "Сейчас заявки не принимаются.")
    await session.commit()
    return choice


@router.post("/2027/invitation")
async def live_invitation(user_id: int = Depends(owner)):
    if phase(datetime.now(timezone.utc)) != "open":
        raise HTTPException(409, "Сейчас заявки не принимаются.")
    return await prepare(user_id, live=True)


async def prepare(user_id: int, *, live: bool):
    from backend.telegram.bot import bot

    # Telegram выдаёт токен выбора адресата только текущему пользователю.
    # Если карточка недоступна, клиент предложит ту же ссылку обычным сообщением.
    try:
        photo = await async_redis.get(PHOTO_KEY)
        if photo and await async_redis.set(f"{PREVIEW}:share:{user_id}", "1", nx=True, ex=5):
            prepared = await bot.save_prepared_inline_message(
                user_id=user_id, result=friend_card(photo.decode(), live=live), allow_user_chats=True,
                allow_group_chats=False, allow_bot_chats=False, allow_channel_chats=False, request_timeout=6,
            )
            return {"prepared_id": prepared.id}
    except (RedisError, TelegramAPIError, TimeoutError):
        pass
    return {"prepared_id": None}
