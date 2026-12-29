"""Личные приглашения внутри стенда. У тестовых аккаунтов нет Telegram-бота."""

import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.routers.friends import get_friends
from backend.api.security import require_same_origin, validate_twa_data
from backend.bonuses import award
from backend.database.models import CompatibilityReport, ContentLog, Friendship, User
from backend.redis_db import async_redis
from deploy.testing import guests
from deploy.testing.pair_cards import initial_role


class NewInvitation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["friend", "partner"]


class Invitation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(pattern=r"^[a-zA-Z0-9_-]{32}$")
    accept: StrictBool = False


async def connect(session, inviter_id, recipient_id, role):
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
            await initial_role(session, existing.id, role)
            await session.commit()
            return existing.status
        if existing.friend_id != recipient_id:
            return existing.status
        existing.status = "accepted"
    elif await session.scalar(select(CompatibilityReport.id).where(pair(CompatibilityReport)).limit(1)):
        # Возвращение доступа к прежнему общему отчёту требует подтверждения второй стороны.
        session.add(Friendship(user_id=recipient_id, friend_id=inviter_id, status="pending"))
        await session.commit()
        return "pending"
    else:
        existing = Friendship(user_id=inviter_id, friend_id=recipient_id, status="accepted")
        session.add(existing)
        await session.flush()
    await initial_role(session, existing.id, role)
    session.add(ContentLog(user_id=inviter_id, kind="friendship"))
    await session.commit()
    await award(inviter_id, "friend_invited")
    return "accepted"


def invitation_router(ids):
    # Тестовый ник не должен раскрывать логин или имитировать привязку к Telegram.
    aliases = {uid: f"azbuka_{i:02}" for i, uid in enumerate(ids, 1)}
    router = APIRouter(prefix="/api/test-friends")

    def alias(uid):
        return aliases.get(uid, f"guest_{abs(uid) % 1000000:06}")

    def invitation_key(user, token):
        # Именованные тестеры и гости приглашают людей только в своём кругу.
        prefix = "guest-invite" if user.get("auth_provider") == "guest" else "invite"
        return f"test:{prefix}:{token}"

    def account(user_data: dict = Depends(validate_twa_data)):
        if user_data["id"] not in aliases and user_data.get("auth_provider") != "guest":
            raise HTTPException(403)
        return user_data

    @router.get("")
    async def people(user: dict = Depends(account), session: AsyncSession = Depends(get_session)):
        data = await get_friends(user_data=user, session=session)
        data.pop("invite_link")
        data["my_alias"] = alias(user["id"])
        reports = (await session.execute(select(
            CompatibilityReport.user_id, CompatibilityReport.friend_id, CompatibilityReport.compat_type,
        ).where(or_(CompatibilityReport.user_id == user["id"], CompatibilityReport.friend_id == user["id"])))).all()
        modes = {b if a == user["id"] else a: mode for a, b, mode in reports}
        for friend in data["friends"]:
            friend["alias"] = alias(friend["id"])
            friend["report_type"] = modes.get(friend["id"])
        return data

    @router.post("/invite", dependencies=[Depends(require_same_origin)])
    async def invite(request: Request, req: NewInvitation | None = None, user: dict = Depends(account)):
        if user.get("auth_provider") == "guest":
            await guests.limit(request, "invite", 20, 120, 60)
        token = secrets.token_urlsafe(24)
        role = req.role if req else "friend"
        await async_redis.set(invitation_key(user, token), f"{user['id']}:{role}", ex=86400)
        return {"token": token}

    @router.post("/status", dependencies=[Depends(require_same_origin)])
    async def status(req: Invitation, user: dict = Depends(account)):
        joined = await async_redis.get(f"test:joined:{user['id']}:{req.token}")
        return {"id": int(joined) if joined else None}

    @router.post("/resolve", dependencies=[Depends(require_same_origin)])
    async def resolve(req: Invitation, user: dict = Depends(account), session: AsyncSession = Depends(get_session)):
        key = invitation_key(user, req.token)
        inactive = HTTPException(410, "Ссылка уже использована или устарела. Попроси новое приглашение.")
        raw = await async_redis.get(key)
        if not raw:
            raise inactive
        source, _, role = (raw.decode() if isinstance(raw, bytes) else raw).partition(":")
        source_id = int(source)
        role = role or "friend"  # Ссылки, созданные до появления ролей.
        if user.get("auth_provider") == "guest":
            if source_id in aliases or not await guests.active(session, source_id):
                raise inactive
        elif source_id not in aliases:
            raise inactive
        if role not in ("friend", "partner"):
            raise inactive
        if source_id == user["id"]:
            raise HTTPException(400, "Это твоя ссылка. Отправь её другу или партнёру.")
        sender = await session.get(User, source_id)
        if not sender or sender.banned:
            raise inactive
        if not req.accept:
            return {"first_name": sender.tg_first_name, "username": sender.username or alias(source_id), "role": role}
        if not await async_redis.getdel(key):
            raise inactive
        status = await connect(session, source_id, user["id"], role)
        if status == "accepted":
            await async_redis.set(f"test:joined:{source_id}:{req.token}", str(user["id"]), ex=86400)
        return {"status": status, "id": source_id}

    return router
