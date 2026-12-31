"""Приглашение на пробную ёлку. Отправка карточки и выбор друга — разные действия."""

from html import escape
from uuid import uuid4

from aiogram.types import (
    FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, InlineQueryResultCachedPhoto, WebAppInfo,
)
from loguru import logger
from redis.exceptions import RedisError

from backend.redis_db import async_redis
from paths import IMAGES
from settings import settings

PREVIEW = "tree2027_preview"
BANNER = IMAGES / "winter" / "new-year-2027.jpg"
PHOTO_KEY = f"{PREVIEW}:telegram-photo"
INVITATION = (
    "🎄 В «Азбуке Я» разыгрывают Premium на год! Выбери игрушку и повесь её на свою ёлку.\n\n"
    "Предпросмотр. Призы пока не разыгрываются."
)


def friend_link() -> str:
    # Общая ссылка открывает личную ёлку адресата и не создаёт связь между профилями.
    return f"{settings.BOT_LINK.rstrip('/')}?startapp={PREVIEW}"


def keyboard(button: InlineKeyboardButton) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[button]])


def friend_card(photo_id: str) -> InlineQueryResultCachedPhoto:
    url = friend_link()
    return InlineQueryResultCachedPhoto(
        id=uuid4().hex, photo_file_id=photo_id, parse_mode="HTML",
        caption=f'{INVITATION}\n\n<a href="{escape(url)}">Открыть ёлку</a>',
        reply_markup=keyboard(InlineKeyboardButton(text="Нарядить ёлку", url=url)),
    )


async def send_preview(bot, chat_id: int):
    """Только адресный показ по явному вызову. Публичного обработчика отправки нет."""
    url = f"{settings.telegram_web_app_url.rstrip('/')}/?page={PREVIEW}"
    message = await bot.send_photo(
        chat_id=chat_id, photo=FSInputFile(BANNER), parse_mode="HTML",
        caption=(
            "🎄 <b>Новогодний розыгрыш в «Азбуке Я»</b>\n\n"
            "Выбери игрушку и повесь её на ёлку, чтобы поучаствовать. "
            "Свою игрушку видишь только ты. Можно позвать друга — у него будет своя ёлка.\n\n"
            "<i>Предпросмотр. Призы пока не разыгрываются.</i>"
        ),
        reply_markup=keyboard(InlineKeyboardButton(
            text="Нарядить ёлку", web_app=WebAppInfo(url=url), style="primary",
        )),
        request_timeout=30,
    )
    if message.photo:
        try:
            await async_redis.set(PHOTO_KEY, message.photo[-1].file_id, ex=30 * 24 * 60 * 60)
        except RedisError:
            logger.warning("Карточка доставлена. Приглашения будут доступны по ссылке без фото.")
    return message
