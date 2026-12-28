import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import validate_twa_data
from backend.billing import add_premium_days
from backend.database.models import Payment, PremiumGift, User
from settings import settings

router = APIRouter()
PAGE_SIZE = 10

# Покупатель и срок всегда берутся из оплаченного заказа.
paid_gifts = (
    select(PremiumGift, Payment.user_id, Payment.premium_period_days, Payment.uuid)
    .join(Payment, Payment.id == PremiumGift.payment_id)
    .where(Payment.success.is_(True), Payment.is_premium_gift.is_(True))
)


@router.get("/api/gifts")
async def sent_gifts(
    response: Response,
    before: int | None = Query(None, gt=0, lt=2**63),
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    response.headers["Cache-Control"] = "private, no-store"
    query = paid_gifts.where(Payment.user_id == user_data["id"])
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
            "link": None if gift.claimed_by else f"{settings.BOT_LINK.rstrip('/')}?startapp=gift_{gift.code}",
        } for gift, _, days, payment_id in rows[:PAGE_SIZE]],
        "more": len(rows) > PAGE_SIZE,
    }


async def received_gift(session: AsyncSession, user_data: dict, *, lock: bool = False):
    # Код приходит в подписанном Telegram start_param. Не помещаем его в URL запросов к API.
    match = re.fullmatch(r"gift_([A-Za-z0-9_-]{32})", user_data.get("start_param", ""))
    if not match:
        raise HTTPException(404, "Открой ссылку на подарок в Telegram.")
    query = paid_gifts.where(PremiumGift.code == match[1])
    if lock:
        query = query.with_for_update(of=PremiumGift)
    row = (await session.execute(query)).one_or_none()
    if not row:
        raise HTTPException(404, "Ссылка на подарок недействительна.")
    gift, sender_id, days, _ = row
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
