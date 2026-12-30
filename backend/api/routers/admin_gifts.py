"""Адресные и свободные сертификаты Premium, выпущенные администратором."""
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import UUID4, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session, require_admin
from backend.api.routers.admin import AccessTarget, resolve_target
from backend.api.routers.gifts import PAGE_SIZE, prepare_download, send_certificate
from backend.api.security import validate_twa_data
from backend.database.models import AdminGift, User
from backend.premium_gifts import gift_link
from backend.pricing import PREMIUM_GIFT_PRICES

router = APIRouter(prefix="/api/admin/gifts")


class Recipient(AccessTarget):
    expected_id: int = Field(gt=0, lt=2**63)


class IssueGift(BaseModel):
    grant_id: UUID4
    days: int = Field(strict=True)
    style: Literal["cocoa", "moon", "post", "pine"]
    to_name: str = Field(default="", max_length=20)
    from_name: str = Field(default="", max_length=20)
    recipient: Recipient | None = None


def describe(gift: AdminGift) -> dict:
    return {
        "id": gift.id,
        "days": gift.days,
        "style": gift.style,
        "to_name": gift.to_name,
        "from_name": gift.from_name,
        "recipient_id": str(gift.recipient_id) if gift.recipient_id else None,
        "created_at": gift.created_at.isoformat() + "Z",
        "sent_at": gift.sent_at.isoformat() + "Z" if gift.sent_at else None,
        "claimed_at": gift.claimed_at.isoformat() + "Z" if gift.claimed_at else None,
        "link": None if gift.claimed_by is not None else gift_link(gift),
    }


@router.get("")
async def history(response: Response, before: int | None = Query(None, gt=0, lt=2**63),
                  user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    response.headers["Cache-Control"] = "private, no-store"
    admin = await require_admin(user_data, session)
    query = select(AdminGift).where(AdminGift.sender_id == admin.id)
    if before:
        query = query.where(AdminGift.id < before)
    gifts = (await session.scalars(query.order_by(AdminGift.id.desc()).limit(PAGE_SIZE + 1))).all()
    return {"gifts": [describe(g) for g in gifts[:PAGE_SIZE]], "more": len(gifts) > PAGE_SIZE}


@router.post("")
async def issue(req: IssueGift, response: Response, user_data: dict = Depends(validate_twa_data),
                session: AsyncSession = Depends(get_session)):
    response.headers["Cache-Control"] = "private, no-store"
    admin = await require_admin(user_data, session)
    if req.days not in PREMIUM_GIFT_PRICES:
        raise HTTPException(422, "Выберите срок подарка.")
    recipient_id = None
    if req.recipient:
        user = await resolve_target(session, req.recipient.username_or_id, req.recipient.expected_id, lock=True)
        if user.banned or user.id == admin.id:
            raise HTTPException(409, "Выберите другого получателя.")
        recipient_id = user.id

    # Повтор после обрыва связи возвращает тот же сертификат, без выпуска второго.
    data = dict(sender_id=admin.id, recipient_id=recipient_id, days=req.days, style=req.style,
                to_name=req.to_name.strip(), from_name=req.from_name.strip())
    await session.execute(insert(AdminGift).values(grant_id=req.grant_id, created_at=datetime.utcnow(), **data)
                          .on_conflict_do_nothing(index_elements=[AdminGift.grant_id]))
    gift = await session.scalar(select(AdminGift).where(AdminGift.grant_id == req.grant_id))
    if any(getattr(gift, key) != value for key, value in data.items()):
        raise HTTPException(409, "Этот номер выпуска уже используется.")
    await session.commit()
    return describe(gift)


@router.post("/{gift_id}/download")
async def save_certificate(gift_id: int, request: Request, response: Response,
                           user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    response.headers["Cache-Control"] = "private, no-store"
    admin = await require_admin(user_data, session)
    gift = await session.get(AdminGift, gift_id) if 0 < gift_id < 2**63 else None
    if not gift or gift.sender_id != admin.id:
        raise HTTPException(404, "Подарок недоступен.")
    if gift.claimed_by is not None:
        raise HTTPException(409, "Подарок уже принят.")
    await session.commit()
    return await prepare_download(request, user_data["id"])


@router.post("/{gift_id}/telegram")
async def telegram(gift_id: int, request: Request, response: Response, prepare: bool = False,
                   user_data: dict = Depends(validate_twa_data), session: AsyncSession = Depends(get_session)):
    response.headers["Cache-Control"] = "private, no-store"
    admin = await require_admin(user_data, session)
    if not 0 < gift_id < 2**63:
        raise HTTPException(404, "Подарок недоступен.")
    gift = await session.scalar(select(AdminGift).where(
        AdminGift.id == gift_id, AdminGift.sender_id == admin.id).with_for_update())
    if not gift:
        raise HTTPException(404, "Подарок недоступен.")
    if gift.claimed_by is not None:
        raise HTTPException(409, "Подарок уже принят.")
    if gift.recipient_id is None:
        if admin.id <= 0:
            raise HTTPException(422, "Для отправки из браузера скачайте сертификат и скопируйте ссылку.")
        await session.commit()
        return await send_certificate(request, admin.id, gift.days, gift_link(gift), prepare=prepare)

    if gift.sent_at:
        return describe(gift)
    target = await session.get(User, gift.recipient_id)
    if not target or target.banned:
        raise HTTPException(403, "Этот аккаунт недоступен.")
    # Не держим транзакцию во время отправки. Если процесс остановится, можно повторить через минуту.
    now = datetime.utcnow()
    if gift.sending_at and gift.sending_at > now - timedelta(minutes=1):
        raise HTTPException(409, "Сертификат уже отправляется. Обновите историю через минуту.")
    gift.sending_at = now
    await session.commit()
    try:
        await send_certificate(request, admin.id, gift.days, gift_link(gift), recipient_id=gift.recipient_id)
    except HTTPException:
        gift.sending_at = None
        await session.commit()
        raise
    gift.sent_at = datetime.utcnow()
    gift.sending_at = None
    await session.commit()
    await session.refresh(gift)
    return describe(gift)
