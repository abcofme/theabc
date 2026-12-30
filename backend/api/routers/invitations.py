"""Одноразовые ссылки на дружбу и выбранный вопрос без передачи данных дневника."""

import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.community_limit import limit
from backend.api.routers import talks
from backend.api.routers.friends import get_friends
from backend.api.routers.pair_cards import initial_role
from backend.api.security import require_same_origin, validate_twa_data
from backend.bonuses import award
from backend.database.models import CompatibilityReport, ContentLog, Friendship, User
from backend.password_auth import BROWSER_USER_ID
from backend.redis_db import async_redis


class NewInvitation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["friend", "partner"]
    card: talks.Card | None = None


class Invitation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(pattern=r"^[a-zA-Z0-9_-]{32}$")
    accept: StrictBool = False


async def connect(session, inviter_id, recipient_id, role, card=None, *, cards=talks, set_role=initial_role):
    # Сериализуем встречные приглашения, чтобы не создать две пары.
    ids = (await session.scalars(
        select(User.id).where(User.id.in_([inviter_id, recipient_id]), User.banned.is_not(True))
        .order_by(User.id).with_for_update()
    )).all()
    if len(ids) != 2 or inviter_id == recipient_id:
        raise HTTPException(403, "Приглашение недоступно.")

    def pair(model):
        return or_(and_(model.user_id == inviter_id, model.friend_id == recipient_id),
                   and_(model.user_id == recipient_id, model.friend_id == inviter_id))

    existing = await session.scalar(select(Friendship).where(pair(Friendship)).with_for_update())
    if existing:
        if existing.status == "accepted":
            await set_role(session, existing.id, role)
            await cards.offer(session, existing.id, inviter_id, card)
            await session.commit()
            return existing.status
        if existing.friend_id != recipient_id:
            await cards.offer(session, existing.id, inviter_id, card)
            if card:
                await session.commit()
            return existing.status
        existing.status = "accepted"
    elif await session.scalar(select(CompatibilityReport.id).where(pair(CompatibilityReport)).limit(1)):
        # Возвращение доступа к прежнему общему отчёту требует подтверждения второй стороны.
        pending = Friendship(user_id=recipient_id, friend_id=inviter_id, status="pending")
        session.add(pending)
        if card:
            await session.flush()
            await cards.offer(session, pending.id, inviter_id, card)
        await session.commit()
        return "pending"
    else:
        existing = Friendship(user_id=inviter_id, friend_id=recipient_id, status="accepted")
        session.add(existing)
        await session.flush()
    await set_role(session, existing.id, role)
    await cards.offer(session, existing.id, inviter_id, card)
    session.add(ContentLog(user_id=inviter_id, kind="friendship"))
    await session.commit()
    await award(inviter_id, "friend_invited")
    return "accepted"


def invitation_router(*, stand=False, cards=talks, set_role=initial_role):
    router = APIRouter(prefix="/api/test-friends" if stand else "/api/invitations")
    namespace = "test" if stand else "community"
    # Для браузера validate_twa_data сверяет cookie, X-ABC-Account, origin и CSRF,
    # а в Mini App принимает подписанный заголовок Telegram без cookie.
    writes = [Depends(require_same_origin)] if stand else []

    def valid_id(uid):
        if stand:
            return -(2**53) < uid < 0
        return uid == BROWSER_USER_ID or 0 < uid < 2**53

    def account(user_data: dict = Depends(validate_twa_data)):
        if not valid_id(user_data["id"]) or (stand and user_data.get("auth_provider") != "browser"):
            raise HTTPException(403)
        return user_data

    router.include_router(cards.router(account))

    @router.get("")
    async def people(user: dict = Depends(account), session: AsyncSession = Depends(get_session)):
        data = await get_friends(user_data=user, session=session)
        if stand:
            data.pop("invite_link")
        friend_ids = [f["id"] for f in data["friends"]]
        reports = (await session.execute(select(
            CompatibilityReport.user_id, CompatibilityReport.friend_id, CompatibilityReport.compat_type,
        ).where(or_(
            and_(CompatibilityReport.user_id == user["id"], CompatibilityReport.friend_id.in_(friend_ids)),
            and_(CompatibilityReport.friend_id == user["id"], CompatibilityReport.user_id.in_(friend_ids)),
        )))).all()
        modes = {b if a == user["id"] else a: (mode, 1 if a == user["id"] else 2) for a, b, mode in reports}
        messages = await cards.visible(session, user["id"], [f["friendship_id"] for f in data["friends"]])
        for friend in data["friends"]:
            friend["report_type"], friend["report_side"] = modes.get(friend["id"], (None, None))
            friend["talks"] = messages[friend["friendship_id"]]
        return data

    @router.post("/invite", dependencies=writes)
    async def invite(request: Request, req: NewInvitation | None = None, user: dict = Depends(account)):
        await limit(request, "invite", 20, 120, 60)
        token = secrets.token_urlsafe(24)
        role = req.role if req else "friend"
        suffix = f":{req.card.topic}:{req.card.depth}" if req and req.card else ""
        await async_redis.set(f"{namespace}:invite:{token}", f"{user['id']}:{role}{suffix}", ex=86400)
        return {"token": token}

    @router.post("/status", dependencies=writes)
    async def status(req: Invitation, user: dict = Depends(account)):
        joined = await async_redis.get(f"{namespace}:joined:{user['id']}:{req.token}")
        return {"id": int(joined) if joined else None}

    @router.post("/resolve", dependencies=writes)
    async def resolve(req: Invitation, user: dict = Depends(account), session: AsyncSession = Depends(get_session)):
        key = f"{namespace}:invite:{req.token}"
        inactive = HTTPException(410, "Ссылка уже использована или устарела. Попроси новое приглашение.")
        raw = await async_redis.get(key)
        if not raw:
            raise inactive
        source, _, payload = (raw.decode() if isinstance(raw, bytes) else raw).partition(":")
        role, _, suffix = payload.partition(":")
        try:
            source_id = int(source)
            topic, _, depth = suffix.partition(":")
            card = talks.Card(topic=topic, depth=int(depth)) if suffix else None
        except ValueError:
            raise inactive from None
        if stand and not role:  # Старые ссылки без роли были только на стенде.
            role = "friend"
        if not valid_id(source_id) or role not in ("friend", "partner"):
            raise inactive
        if source_id == user["id"]:
            raise HTTPException(400, "Это твоя ссылка. Отправь её другу или партнёру.")
        sender = await session.get(User, source_id)
        if not sender or sender.banned:
            raise inactive
        question = {"card": card.model_dump()} if card else {}
        if not req.accept:
            return {"first_name": sender.tg_first_name, "username": sender.username, "role": role, **question}
        if await async_redis.getdel(key) != raw:
            raise inactive
        status = await connect(session, source_id, user["id"], role, card, cards=cards, set_role=set_role)
        if status == "accepted":
            await async_redis.set(f"{namespace}:joined:{source_id}:{req.token}", str(user["id"]), ex=86400)
        return {"status": status, "id": source_id, **question}

    return router


router = invitation_router()
