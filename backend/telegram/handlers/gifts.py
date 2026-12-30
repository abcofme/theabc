"""Открытие сертификата по /start или пересланной ссылке. Подписку включает только кнопка."""
from aiogram import F
from aiogram.enums import ChatType
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandObject, CommandStart
from aiogram.filters.callback_data import CallbackData
from aiogram.fsm.context import FSMContext
from aiogram.types import CallbackQuery, Message
from aiogram.utils.keyboard import InlineKeyboardBuilder
from fastapi import HTTPException

from backend.database.patterns.dao import DataAccessObject
from backend.premium_gifts import received_gift, redeem_gift
from backend.telegram.bot import dp
from backend.telegram.keyboards.start import start_kb
from settings import settings


class AcceptGift(CallbackData, prefix="accept"):
    payload: str


def forwarded_gift(message: Message):
    # Уже выданные QR-коды и подписи содержат startapp. Можно прислать их ссылку прямо боту.
    bot_link = settings.BOT_LINK.rstrip("/")
    prefixes = (f"{bot_link}?startapp=gift_", f"{bot_link}?start=gift_")
    gift_base = f"{settings.WEB_APP_URL.rstrip('/')}/gift/"
    urls = (message.text or message.caption or "").split()
    urls.extend(entity.url for entity in message.entities or message.caption_entities or [] if entity.url)
    payloads = set()
    for url in urls:
        if url.startswith(prefixes):
            payloads.add(url.split("=", 1)[1])
        elif url.startswith(gift_base):
            payloads.add("gift_" + url.removeprefix(gift_base))
    if not payloads:
        return False
    return {"payload": payloads.pop() if len(payloads) == 1 else ""}


@dp.message(CommandStart(deep_link=True, magic=F.args.startswith("gift_")))
@dp.message(forwarded_gift)
async def show_gift(message: Message, dao: DataAccessObject, state: FSMContext,
                    command: CommandObject | None = None, payload: str = ""):
    if message.chat.type != ChatType.PRIVATE or not message.from_user or message.chat.id != message.from_user.id:
        return
    if command:
        payload = command.args
    await state.clear()
    if not payload:
        await message.answer("Пришли одну ссылку на подарок.")
        return
    try:
        async with dao.session.begin():
            gift, days = await received_gift(dao.session, message.from_user.id, payload)
            claimed = gift.claimed_by is not None
    except HTTPException as error:
        await message.answer(error.detail)
        return
    if claimed:
        await message.answer("Этот подарок уже активирован на твоём аккаунте.", reply_markup=start_kb())
        return
    keyboard = InlineKeyboardBuilder()
    keyboard.button(text="Принять подарок", callback_data=AcceptGift(payload=payload), style="primary")
    await message.answer(
        f"🎁 <b>Тебе дарят Premium на {days} дней в «Азбуке Я»</b>\n\n"
        "Нажми «Принять подарок», чтобы активировать подписку на этом аккаунте.",
        reply_markup=keyboard.as_markup(),
    )


@dp.callback_query(AcceptGift.filter())
async def accept_gift(callback: CallbackQuery, callback_data: AcceptGift, dao: DataAccessObject):
    message = callback.message
    if not isinstance(message, Message) or message.chat.type != ChatType.PRIVATE or message.chat.id != callback.from_user.id:
        await callback.answer("Открой подарок в личном чате с ботом.", show_alert=True)
        return
    try:
        async with dao.session.begin():
            days = await redeem_gift(dao.session, callback.from_user.id, callback_data.payload)
    except HTTPException as error:
        await callback.answer(error.detail, show_alert=True)
        return
    await callback.answer("Подарок принят!")
    try:
        await message.edit_text(f"🎁 <b>Подарок принят!</b>\n\nДобавлено {days} дней Premium.", reply_markup=start_kb())
    except TelegramBadRequest as error:
        if "message is not modified" not in error.message:
            raise
