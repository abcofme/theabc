"""Подарки Premium в Telegram и Mini App."""
import re
from base64 import b32decode, b32encode, urlsafe_b64decode, urlsafe_b64encode
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import literal, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.billing import INTRO_DURATION, add_premium_days
from backend.database.models import AdminGift, Payment, PremiumGift, User
from settings import settings

# Покупатель и срок всегда берутся из оплаченного заказа.
paid_gifts = (
    select(PremiumGift, Payment.user_id, Payment.premium_period_days)
    .join(Payment, Payment.id == PremiumGift.payment_id)
    .where(Payment.success.is_(True), Payment.is_premium_gift.is_(True))
)


# В последнем символе Base32 для 12 байт данных значим только один бит.
SERIAL = re.compile(r"(?:[A-Z2-7]{5}-){3}[A-Z2-7]{4}[AQ]")


def gift_link(gift: PremiumGift | AdminGift) -> str:
    # Первые 96 случайных бит уже есть у всех выпущенных подарков.
    # Base32 даёт номер в одном регистре без пробелов и служебных символов URL.
    number = b32encode(urlsafe_b64decode(gift.code[:16])).decode().rstrip("=")
    serial = "-".join(number[i:i+5] for i in range(0, len(number), 5))
    return f"{settings.WEB_APP_URL.rstrip('/')}/gift/{serial}"


def telegram_gift_link(serial: str) -> str:
    if not SERIAL.fullmatch(serial):
        raise HTTPException(404, "Проверь номер подарка.")
    return f"{settings.BOT_LINK.rstrip('/')}?start=gift_{serial}"


async def resolve_serial(session: AsyncSession, serial: str) -> tuple[bool, str]:
    prefix = urlsafe_b64encode(b32decode(serial.replace("-", "") + "====")).decode()
    # Номер одинакового формата для обоих видов подарков. При совпадении
    # префиксов ничего не выдаём. Дальше проверяем полный код и права получателя.
    admin = select(literal(True), AdminGift.code).where(AdminGift.code.startswith(prefix, autoescape=True))
    paid = select(literal(False), PremiumGift.code).where(PremiumGift.code.startswith(prefix, autoescape=True))
    matches = (await session.execute(admin.union_all(paid).limit(2))).all()
    if len(matches) != 1:
        raise HTTPException(404, "Ссылка на подарок недействительна.")
    return matches[0][0], matches[0][1]


async def received_gift(session: AsyncSession, user_id: int, payload: str, *, lock: bool = False):
    # Старые QR и подписанный start_param Mini App по-прежнему содержат полный код.
    legacy = re.fullmatch(r"gift_(admin_)?([A-Za-z0-9_-]{32})", payload)
    if legacy:
        is_admin, code = bool(legacy[1]), legacy[2]
    elif payload.startswith("gift_") and SERIAL.fullmatch(payload[5:]):
        is_admin, code = await resolve_serial(session, payload[5:])
    else:
        raise HTTPException(404, "Проверь ссылку на подарок.")
    if is_admin:
        model = AdminGift
        query = select(AdminGift, AdminGift.sender_id, AdminGift.days).where(AdminGift.code == code)
    else:
        model = PremiumGift
        query = paid_gifts.where(PremiumGift.code == code)
    if lock:
        query = query.with_for_update(of=model)
    row = (await session.execute(query)).one_or_none()
    if not row:
        raise HTTPException(404, "Ссылка на подарок недействительна.")
    gift, sender_id, days = row
    if isinstance(gift, AdminGift) and gift.recipient_id is not None and gift.recipient_id != user_id:
        raise HTTPException(403, "Этот подарок предназначен другому получателю.")
    if gift.claimed_by is not None and gift.claimed_by != user_id:
        raise HTTPException(409, "Этот подарок уже получил другой человек.")
    if sender_id == user_id:
        raise HTTPException(409, "Это твой подарок. Отправь ссылку другому человеку.")
    return gift, days


async def redeem_gift(session: AsyncSession, user_id: int, payload: str) -> int:
    # Блокируем и подарок (два получателя), и профиль (два подарка или одновременная оплата).
    gift, days = await received_gift(session, user_id, payload, lock=True)
    user = await session.get(User, user_id, with_for_update={"key_share": True}, populate_existing=True)
    if not user or user.banned:
        raise HTTPException(403, "Этот аккаунт недоступен.")
    if gift.claimed_by is None:
        gift.claimed_by = user.id
        gift.claimed_at = datetime.utcnow()
        # В чате можно принять подарок до первого открытия профиля.
        if settings.INTRO_FREE_ACCESS and user.free_access_until is None:
            user.free_access_until = (user.first_opened_at or gift.claimed_at) + INTRO_DURATION
        add_premium_days(user, days, gift.claimed_at)
    return days
