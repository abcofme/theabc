from datetime import datetime
from html import escape
from secrets import token_urlsafe
from uuid import uuid4

from aiogram.exceptions import TelegramAPIError, TelegramForbiddenError
from aiogram.types import BufferedInputFile, InlineKeyboardButton, InlineKeyboardMarkup, InlineQueryResultCachedPhoto
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import validate_twa_data
from backend.database.models import Payment, PremiumGift
from backend.premium_gifts import gift_link, paid_gifts, received_gift, redeem_gift, telegram_gift_link
from backend.redis_db import async_redis
from settings import settings

router = APIRouter()
PAGE_SIZE = 10


@router.api_route("/gift/{serial}", methods=["GET", "HEAD"], include_in_schema=False)
async def open_certificate(serial: str):
    # Запрос превью мессенджером не обращается к подарку и ничего не активирует.
    return RedirectResponse(telegram_gift_link(serial), status_code=302, headers={
        "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow",
    })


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


async def certificate_photo(request: Request) -> bytes:
    photo = await request.body()
    if (request.headers.get("content-type") != "image/jpeg" or len(photo) > 512 * 1024
            or not photo.startswith(b"\xff\xd8\xff") or not photo.endswith(b"\xff\xd9")):
        raise HTTPException(422, "Не удалось прочитать картинку сертификата.")
    return photo


async def prepare_download(request: Request, owner: int):
    # Telegram скачивает по HTTPS без заголовков Mini App. Файл живёт две минуты,
    # адрес не содержит ни номера сертификата, ни Telegram ID.
    photo = await certificate_photo(request)
    token = token_urlsafe(24)
    try:
        if not await async_redis.set(f"gift:save:{owner}", "1", nx=True, ex=3):
            raise HTTPException(429, "Подожди несколько секунд перед повторным сохранением.")
        await async_redis.set(f"gift:file:{token}", photo, ex=120)
    except RedisError:
        raise HTTPException(503, "Не удалось подготовить файл. Попробуй позже.") from None
    return {"url": f"{settings.telegram_web_app_url.rstrip('/')}/api/gifts/files/{token}.jpg",
            "file_name": "azbuka-premium.jpg"}


@router.api_route("/api/gifts/files/{token}.jpg", methods=["GET", "HEAD"], include_in_schema=False)
async def download_certificate(token: str):
    # Клиент может сначала проверить файл через HEAD и только затем сделать GET.
    try:
        photo = await async_redis.get(f"gift:file:{token}") if len(token) == 32 else None
    except RedisError:
        raise HTTPException(503, "Не удалось загрузить сертификат.") from None
    if not photo:
        raise HTTPException(404, "Срок ссылки истёк. Сохрани сертификат ещё раз.")
    return Response(content=photo, media_type="image/jpeg", headers={
        "Content-Disposition": 'attachment; filename="azbuka-premium.jpg"',
        "Access-Control-Allow-Origin": "https://web.telegram.org",
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox", "X-Robots-Tag": "noindex, nofollow",
    })


async def owned_gift(gift_id: int, owner: int, session: AsyncSession):
    if owner <= 0 or not 0 < gift_id < 2**63:
        raise HTTPException(404, "Подарок недоступен.")
    # Клиент присылает только картинку. Адресат копии, срок и ссылка определяются сервером.
    row = (await session.execute(paid_gifts.where(PremiumGift.id == gift_id, Payment.user_id == owner))).one_or_none()
    if not row:
        raise HTTPException(404, "Подарок недоступен.")
    gift, _, days = row
    if gift.claimed_by is not None:
        raise HTTPException(409, "Подарок уже принят.")
    return gift, days


@router.post("/api/gifts/{gift_id}/download")
async def save_certificate(gift_id: int, request: Request, response: Response,
                           user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    response.headers["Cache-Control"] = "private, no-store"
    await owned_gift(gift_id, user_data["id"], session)
    await session.commit()
    return await prepare_download(request, user_data["id"])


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
    gift, days = await owned_gift(gift_id, owner, session)
    link = gift_link(gift)
    await session.commit()
    return await send_certificate(request, owner, days, link, prepare=prepare)


async def send_certificate(request: Request, owner: int, days: int, link: str, *,
                           prepare: bool = False, recipient_id: int | None = None):
    from backend.telegram.bot import bot

    photo = await certificate_photo(request)
    try:
        reserved = await async_redis.set(f"gift:telegram:{owner}", "1", nx=True, ex=5)
    except RedisError:
        raise HTTPException(503, "Не удалось подготовить отправку. Попробуй позже.") from None
    if not reserved:
        raise HTTPException(429, "Подожди несколько секунд перед повторной отправкой.")

    # В Telegram открываем бота напрямую. В подписи остаётся кликабельный текст,
    # в том числе при пересылке фото без клавиатуры.
    url = telegram_gift_link(link.rsplit("/", 1)[1])
    caption = (f"🎁 <b>Тебе в подарок Premium на {days} дней в «Азбуке Я»!</b>\n\n"
               'В чате с ботом нажми «Старт», если потребуется, а затем «Принять подарок».\n\n'
               f'<a href="{escape(url)}">Открыть подарок</a>')
    keyboard = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="Открыть подарок", url=url)]])
    # Адресный подарок отправляем только получателю. Для пересылки нужна копия у отправителя.
    direct = recipient_id is not None
    try:
        copy = await bot.send_photo(
            chat_id=recipient_id if direct else owner, photo=BufferedInputFile(photo, filename="certificate.jpg"),
            caption=caption, parse_mode="HTML", reply_markup=keyboard, disable_notification=not direct,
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
                    parse_mode="HTML", reply_markup=keyboard,
                ),
            )
            expiry = message.expiration_date
            return {"prepared_id": message.id, "expires": int(expiry.timestamp()) if isinstance(expiry, datetime) else expiry}
        except (TelegramAPIError, TimeoutError):
            pass  # Копия со ссылкой уже есть в чате покупателя.
    return {"prepared_id": None, "bot_link": settings.BOT_LINK.rstrip("/")}


@router.get("/api/gifts/preview")
async def preview_gift(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    gift, days = await received_gift(session, user_data["id"], user_data.get("start_param", ""))
    return {"days": days, "claimed": gift.claimed_by is not None}


@router.post("/api/gifts/claim")
async def claim_gift(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    days = await redeem_gift(session, user_data["id"], user_data.get("start_param", ""))
    await session.commit()
    return {"days": days, "claimed": True}
