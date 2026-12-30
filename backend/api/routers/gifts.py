import re
from datetime import datetime
from uuid import uuid4

from aiogram.exceptions import TelegramAPIError, TelegramForbiddenError
from aiogram.types import BufferedInputFile, InlineKeyboardButton, InlineKeyboardMarkup, InlineQueryResultCachedPhoto
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import validate_twa_data
from backend.billing import add_premium_days
from backend.database.models import AdminGift, Payment, PremiumGift, User
from backend.redis_db import async_redis
from settings import settings

router = APIRouter()
PAGE_SIZE = 10

# Покупатель и срок всегда берутся из оплаченного заказа.
paid_gifts = (
    select(PremiumGift, Payment.user_id, Payment.premium_period_days)
    .join(Payment, Payment.id == PremiumGift.payment_id)
    .where(Payment.success.is_(True), Payment.is_premium_gift.is_(True))
)


def gift_link(gift: PremiumGift | AdminGift) -> str:
    prefix = "gift_admin_" if isinstance(gift, AdminGift) else "gift_"
    return f"{settings.BOT_LINK.rstrip('/')}?startapp={prefix}{gift.code}"


@router.get("/api/gifts")
async def sent_gifts(
    response: Response,
    before: int | None = Query(None, gt=0, lt=2**63),
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    response.headers["Cache-Control"] = "private, no-store"
    query = paid_gifts.add_columns(Payment.uuid).where(Payment.user_id == user_data["id"])
    if before:
        query = query.where(PremiumGift.id < before)
    rows = (await session.execute(query.order_by(PremiumGift.id.desc()).limit(PAGE_SIZE + 1))).all()
    return {
        "gifts": [{
            "id": gift.id,
            "payment_id": payment_id,
            "days": days,
            "created_at": gift.created_at.isoformat() + "Z",
            "claimed_at": gift.claimed_at.isoformat() + "Z" if gift.claimed_at else None,
            "link": None if gift.claimed_by else gift_link(gift),
        } for gift, _, days, payment_id in rows[:PAGE_SIZE]],
        "more": len(rows) > PAGE_SIZE,
    }


@router.post("/api/gifts/{gift_id}/telegram")
async def share_certificate(
    gift_id: int,
    request: Request,
    response: Response,
    prepare: bool = False,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    response.headers["Cache-Control"] = "private, no-store"
    owner = user_data["id"]
    if owner <= 0 or not 0 < gift_id < 2**63:
        raise HTTPException(404, "Подарок недоступен.")
    # Клиент присылает только картинку. Адресат копии, срок и ссылка определяются сервером.
    row = (await session.execute(paid_gifts.where(PremiumGift.id == gift_id, Payment.user_id == owner))).one_or_none()
    if not row:
        raise HTTPException(404, "Подарок недоступен.")
    gift, _, days = row
    if gift.claimed_by is not None:
        raise HTTPException(409, "Подарок уже принят.")
    link = gift_link(gift)
    await session.commit()
    return await send_certificate(request, owner, days, link, prepare=prepare)


async def send_certificate(request: Request, owner: int, days: int, link: str, *,
                           prepare: bool = False, recipient_id: int | None = None):
    from backend.telegram.bot import bot

    photo = await request.body()
    if (request.headers.get("content-type") != "image/jpeg" or len(photo) > 512 * 1024
            or not photo.startswith(b"\xff\xd8\xff") or not photo.endswith(b"\xff\xd9")):
        raise HTTPException(422, "Не удалось прочитать картинку сертификата.")
    try:
        reserved = await async_redis.set(f"gift:telegram:{owner}", "1", nx=True, ex=5)
    except RedisError:
        raise HTTPException(503, "Не удалось подготовить отправку. Попробуй позже.") from None
    if not reserved:
        raise HTTPException(429, "Подожди несколько секунд перед повторной отправкой.")

    caption = (f"🎁 Тебе в подарок Premium на {days} дней в «Азбуке Я»!\n\n"
               f"Открой ссылку и нажми «Принять подарок».\n{link}")
    keyboard = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="Открыть подарок", url=link)]])
    # Адресный подарок отправляем только получателю. Для пересылки нужна копия у отправителя.
    direct = recipient_id is not None
    try:
        copy = await bot.send_photo(
            chat_id=recipient_id if direct else owner, photo=BufferedInputFile(photo, filename="certificate.jpg"),
            caption=caption, parse_mode=None, reply_markup=keyboard, disable_notification=not direct,
            request_timeout=20,
        )
    except TelegramForbiddenError:
        if direct:
            raise HTTPException(403, "Бот не может написать получателю. Передайте ему ссылку вручную.") from None
        raise HTTPException(403, "Открой чат с ботом «Азбука Я» и нажми «Старт», затем повтори отправку.") from None
    except (TelegramAPIError, TimeoutError):
        if direct:
            raise HTTPException(502, "Telegram не подтвердил отправку. Проверьте доставку перед повтором.") from None
        raise HTTPException(502, "Проверь чат с ботом «Азбука Я». Если картинки нет, попробуй ещё раз.") from None

    if not direct and prepare and copy.photo:
        try:
            message = await bot.save_prepared_inline_message(
                user_id=owner, allow_user_chats=True, allow_group_chats=False, allow_bot_chats=False,
                allow_channel_chats=False, request_timeout=10,
                result=InlineQueryResultCachedPhoto(
                    id=uuid4().hex, photo_file_id=copy.photo[-1].file_id, caption=caption,
                    parse_mode=None, reply_markup=keyboard,
                ),
            )
            expiry = message.expiration_date
            return {"prepared_id": message.id, "expires": int(expiry.timestamp()) if isinstance(expiry, datetime) else expiry}
        except (TelegramAPIError, TimeoutError):
            pass  # Копия со ссылкой уже есть в чате покупателя.
    return {"prepared_id": None}


async def received_gift(session: AsyncSession, user_data: dict, *, lock: bool = False):
    # Код приходит в подписанном Telegram start_param. Не помещаем его в URL запросов к API.
    match = re.fullmatch(r"gift_(admin_)?([A-Za-z0-9_-]{32})", user_data.get("start_param", ""))
    if not match:
        raise HTTPException(404, "Открой ссылку на подарок в Telegram.")
    if match[1]:
        model = AdminGift
        query = select(AdminGift, AdminGift.sender_id, AdminGift.days).where(
            AdminGift.code == match[2])
    else:
        model = PremiumGift
        query = paid_gifts.where(PremiumGift.code == match[2])
    if lock:
        query = query.with_for_update(of=model)
    row = (await session.execute(query)).one_or_none()
    if not row:
        raise HTTPException(404, "Ссылка на подарок недействительна.")
    gift, sender_id, days = row
    if isinstance(gift, AdminGift) and gift.recipient_id is not None and gift.recipient_id != user_data["id"]:
        raise HTTPException(403, "Этот подарок предназначен другому получателю.")
    if gift.claimed_by is not None and gift.claimed_by != user_data["id"]:
        raise HTTPException(409, "Этот подарок уже получил другой человек.")
    if sender_id == user_data["id"]:
        raise HTTPException(409, "Это твой подарок. Отправь ссылку другому человеку.")
    return gift, days


@router.get("/api/gifts/preview")
async def preview_gift(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    gift, days = await received_gift(session, user_data)
    return {"days": days, "claimed": gift.claimed_by is not None}


@router.post("/api/gifts/claim")
async def claim_gift(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    # Блокируем и подарок (два получателя), и профиль (два подарка или одновременная оплата).
    gift, days = await received_gift(session, user_data, lock=True)
    user = await session.get(User, user_data["id"], with_for_update={"key_share": True}, populate_existing=True)
    if not user or user.banned:
        raise HTTPException(403, "Этот аккаунт недоступен.")
    if gift.claimed_by is None:
        gift.claimed_by = user.id
        gift.claimed_at = datetime.utcnow()
        add_premium_days(user, days, gift.claimed_at)
        await session.commit()
    return {"days": days, "claimed": True}
