from typing import Literal

from aiogram.exceptions import TelegramAPIError
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict
from redis.exceptions import RedisError

from backend.api.security import validate_twa_data
from backend.redis_db import async_redis
from backend.telegram.new_year import INVITATION, PHOTO_KEY, PREVIEW, friend_card, friend_link

router = APIRouter(prefix="/api/new-year/preview")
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


@router.get("")
async def my_tree(user_id: int = Depends(owner)):
    try:
        toy = await async_redis.get(f"{PREVIEW}:toy:{user_id}")
    except RedisError:
        raise HTTPException(503, "Не удалось загрузить ёлку. Попробуй ещё раз.") from None
    return {"toy": toy.decode() if toy else None, "link": friend_link(), "invitation": INVITATION}


@router.put("")
async def decorate(choice: Ornament, user_id: int = Depends(owner)):
    # Повторный клик или смена игрушки перезаписывает один ключ владельца.
    try:
        await async_redis.set(f"{PREVIEW}:toy:{user_id}", choice.toy, ex=PREVIEW_TTL)
    except RedisError:
        raise HTTPException(503, "Не удалось повесить игрушку. Попробуй ещё раз.") from None
    return choice


@router.post("/invitation")
async def prepare_invitation(user_id: int = Depends(owner)):
    from backend.telegram.bot import bot

    # Telegram выдаёт токен выбора адресата только текущему пользователю.
    # Если карточка недоступна, клиент предложит ту же ссылку обычным сообщением.
    try:
        photo = await async_redis.get(PHOTO_KEY)
        if photo and await async_redis.set(f"{PREVIEW}:share:{user_id}", "1", nx=True, ex=5):
            prepared = await bot.save_prepared_inline_message(
                user_id=user_id, result=friend_card(photo.decode()), allow_user_chats=True,
                allow_group_chats=False, allow_bot_chats=False, allow_channel_chats=False, request_timeout=6,
            )
            return {"prepared_id": prepared.id}
    except (RedisError, TelegramAPIError, TimeoutError):
        pass
    return {"prepared_id": None}
