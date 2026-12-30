"""Личные и групповые встречи. Ссылка не заменяет проверку участия при входе в чат."""
import hashlib
import secrets
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.community_limit import limit
from backend.api.security import validate_twa_data
from backend.database.models import (
    User, cabinet_leads as leads, cabinet_meetings as meetings,
    cabinet_messages as messages, cabinet_participants as participants,
)

router = APIRouter(prefix="/meetings")
Account = Annotated[dict, Depends(validate_twa_data)]
Database = Annotated[AsyncSession, Depends(get_session)]
M, P, C = meetings.c, participants.c, messages.c
CAPACITY = 16
active_host = M.owner.in_(select(User.id).where(User.banned.is_not(True)))


def now_msk():
    return datetime.now(ZoneInfo("Europe/Moscow")).strftime("%Y-%m-%dT%H:%M")


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @field_validator("*")
    @classmethod
    def printable(cls, text):
        if isinstance(text, str) and not text.replace("\n", " ").isprintable():
            raise ValueError("Недопустимый символ")
        return text


class Announcement(Input):
    kind: Literal["private", "group"]
    host: str = Field(min_length=1, max_length=48, pattern=r"^[^\n]+$")
    title: str = Field(min_length=1, max_length=80, pattern=r"^[^\n]+$")
    date: str = Field(pattern=r"^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$")

    @field_validator("date")
    @classmethod
    def valid_time(cls, value):
        datetime.strptime(value, "%Y-%m-%dT%H:%M")
        return value


class Invitation(Input):
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{32}$")


class Booking(Invitation):
    alias: str = Field(min_length=1, max_length=48, pattern=r"^[^\n]+$")
    consent: bool = Field(strict=True)


class Decision(Input):
    accept: bool = Field(strict=True)


class Message(Input):
    body: str = Field(min_length=1, max_length=1200)


def summary(row):
    return {key: row[key] for key in ("id", "kind", "host", "title", "date")}


async def room(db, room_id, lock=False):
    query = select(meetings).where(M.id == room_id, active_host)
    row = (await db.execute(query.with_for_update() if lock else query)).mappings().one_or_none()
    if not row:
        raise HTTPException(404, "Встреча не найдена.")
    return row


async def access(db, room_id, user_id, lock=False, host_only=False):
    record = await room(db, room_id, lock)
    if record.owner == user_id:
        return record, None
    if not host_only:
        # Отзыв доступа и удаление заявки не должны разрывать проверку и чтение переписки.
        member = (await db.execute(select(participants).where(
            P.meeting == room_id, P.account == user_id,
        ).with_for_update(read=True))).mappings().one_or_none()
        if member:
            return record, member
    raise HTTPException(404, "Встреча не найдена.")


@router.get("")
async def list_meetings(user: Account, db: Database, hosting: bool = False):
    if hosting:
        rows = (await db.execute(
            select(meetings, func.count(P.id).filter(P.stage == "pending").label("pending"))
            .outerjoin(participants, P.meeting == M.id).where(M.owner == user["id"])
            .group_by(M.id).order_by(M.date.desc())
        )).mappings()
        return [{**summary(row), "pending": row.pending} for row in rows]
    rows = (await db.execute(
        select(meetings, P.stage).join(participants, P.meeting == M.id)
        .where(P.account == user["id"], active_host).order_by(M.date.desc())
    )).mappings()
    return [{**summary(row), "stage": row.stage} for row in rows]


@router.post("", status_code=201)
async def schedule(data: Announcement, request: Request, user: Account, db: Database):
    await limit(request, "consultation", 15, 150, 60)
    if data.date <= now_msk():
        raise HTTPException(422, "Выбери будущее время по Москве.")
    row = (await db.execute(meetings.insert().values(
        **data.model_dump(), owner=user["id"], token=secrets.token_urlsafe(24),
    ).returning(*meetings.c))).mappings().one()
    await db.commit()
    return summary(row)


async def by_token(db, token, user_id, lock=False):
    query = select(meetings).where(M.token == token, M.date > now_msk(), active_host)
    row = (await db.execute(query.with_for_update() if lock else query)).mappings().one_or_none()
    if not row:
        raise HTTPException(410, "Запись по этой ссылке закончилась. Проверь свои встречи или попроси новую ссылку.")
    if row.owner == user_id:
        raise HTTPException(400, "Это твоя встреча. Передай эту ссылку участнику.")
    return row


def private_marker(token):
    # После первой заявки исходный токен отозван. В том же поле (32 символа)
    # остаётся отпечаток для возврата участника. «!» запрещён в кодах приглашений.
    return "!" + hashlib.sha256(token.encode("ascii")).hexdigest()[:31]


@router.post("/preview")
async def preview(data: Invitation, request: Request, user: Account, db: Database):
    await limit(request, "meeting_preview", 60, 600, 60)
    # Срок записи не ограничивает доступ к уже поданной заявке или открытому чату.
    own = (await db.execute(
        select(meetings, P.stage).join(participants, P.meeting == M.id)
        .where(active_host, M.token.in_((data.token, private_marker(data.token))),
               P.account == user["id"], P.stage.in_(("pending", "accepted")))
    )).mappings().one_or_none()
    if own:
        return {**summary(own), "stage": own.stage}
    row = await by_token(db, data.token, user["id"])
    return summary(row)


@router.post("/book", status_code=201)
async def book(data: Booking, request: Request, user: Account, db: Database):
    if not data.consent:
        raise HTTPException(422, "Для записи нужно согласие.")
    await limit(request, "booking", 20, 200, 60)
    row = await by_token(db, data.token, user["id"], lock=True)
    members = (await db.execute(select(participants).where(P.meeting == row.id))).mappings().all()
    if any(m.account == user["id"] for m in members):
        raise HTTPException(409, "Ты уже подал заявку. Проверь свои встречи.")
    if len([m for m in members if m.stage in ("pending", "accepted")]) >= CAPACITY:
        raise HTTPException(409, "В группе пока нет свободных мест.")
    if data.alias.casefold() in {row.host.casefold(), *(m.alias.casefold() for m in members)}:
        raise HTTPException(409, "Такое имя уже занято. Выбери другой псевдоним.")
    lead_id = await db.scalar(leads.insert().values(
        owner_id=row.owner, name=data.alias, topic=row.title, stage="Новая",
        date=row.date, todo="Подтвердить встречу", note="",
    ).returning(leads.c.id))
    await db.execute(participants.insert().values(
        meeting=row.id, account=user["id"], lead=lead_id, alias=data.alias, stage="pending",
    ))
    if row.kind == "private":
        await db.execute(meetings.update().where(M.id == row.id).values(token=private_marker(data.token)))
    await db.commit()
    return {**summary(row), "stage": "pending"}


@router.get("/{room_id}")
async def detail(room_id: UUID, user: Account, db: Database, before: int | None = Query(default=None, ge=1, le=2**31 - 1)):
    row, member = await access(db, room_id, user["id"])
    result = {**summary(row), "hosting": member is None, "messages": []}
    if member is None:
        result["token"] = row.token if row.token and not row.token.startswith("!") and row.date > now_msk() else None
        members = (await db.execute(select(P.id, P.alias, P.stage, P.lead).where(
            P.meeting == room_id,
        ).order_by(P.alias))).mappings()
        result["members"] = [dict(m) for m in members]
    else:
        result.update(stage=member.stage, alias=member.alias)
        if member.stage != "accepted":
            return result
    # Вступившие позже не видят прежнюю переписку даже при прокрутке.
    history = select(C.sequence, C.body, C.sent_at, C.sender, P.alias).outerjoin(
        participants, and_(P.id == C.sender, P.meeting == C.meeting),
    ).where(C.meeting == room_id, C.sequence >= (member.since if member else 1))
    if before is not None:
        history = history.where(C.sequence < before)
    records = (await db.execute(history.order_by(C.sequence.desc()).limit(51))).mappings().all()
    result["older"] = len(records) > 50
    result["messages"] = [
        {"sequence": line.sequence, "sent_at": line.sent_at, "body": line.body,
         "author": row.host if line.sender is None else line.alias, "host": line.sender is None,
         "mine": line.sender == (member.id if member else None)}
        for line in reversed(records[:50])
    ]
    return result


async def set_status(db, row, member, new):
    # Заметки и внутренние шаги специалиста не возвращаются клиенту.
    accepted = new == "accepted"
    await db.execute(participants.update().where(P.id == member.id).values(
        stage=new, since=row.sequence + 1 if accepted else None,
    ))
    await db.execute(leads.update().where(leads.c.id == member.lead).values(
        stage="В работе" if accepted else "Завершена", revision=leads.c.revision + 1,
        todo="Провести встречу" if accepted else "",
    ))
    await db.commit()
    return {"stage": new}


@router.post("/{room_id}/participants/{member_id}")
async def decide(room_id: UUID, member_id: UUID, data: Decision, user: Account, db: Database):
    row, _ = await access(db, room_id, user["id"], lock=True, host_only=True)
    member = (await db.execute(select(participants).where(
        P.meeting == room_id, P.id == member_id,
    ).with_for_update())).mappings().one_or_none()
    if not member:
        raise HTTPException(404, "Заявка не найдена.")
    if member.stage != "pending" and not (member.stage == "accepted" and not data.accept):
        raise HTTPException(409, "Решение по заявке уже принято.")
    return await set_status(db, row, member, "accepted" if data.accept else "declined")


@router.post("/{room_id}/leave")
async def leave(room_id: UUID, user: Account, db: Database):
    row, member = await access(db, room_id, user["id"], lock=True)
    if not member or member.stage not in ("pending", "accepted"):
        raise HTTPException(409, "Нет активной записи.")
    return await set_status(db, row, member, "left")


@router.post("/{room_id}/close", status_code=204)
async def close(room_id: UUID, user: Account, db: Database):
    await access(db, room_id, user["id"], lock=True, host_only=True)
    await db.execute(leads.update().where(leads.c.id.in_(
        select(P.lead).where(P.meeting == room_id),
    )).values(stage="Завершена", todo="", revision=leads.c.revision + 1))
    await db.execute(meetings.delete().where(M.id == room_id))
    await db.commit()


@router.post("/{room_id}/messages", status_code=201)
async def post(room_id: UUID, data: Message, request: Request, user: Account, db: Database):
    await limit(request, "meeting_message", 45, 600, 60)
    row, member = await access(db, room_id, user["id"], lock=True)
    if member and member.stage != "accepted":
        raise HTTPException(403, "В чат можно писать только после подтверждения.")
    await db.execute(meetings.update().where(M.id == row.id).values(sequence=row.sequence + 1))
    await db.execute(messages.insert().values(
        meeting=room_id, sequence=row.sequence + 1, sender=member.id if member else None, body=data.body,
    ))
    await db.commit()
    return {"sequence": row.sequence + 1}


@router.delete("/{room_id}/messages/{sequence}", status_code=204)
async def remove(room_id: UUID, sequence: Annotated[int, Path(ge=1, le=2**31 - 1)], user: Account, db: Database):
    row, member = await access(db, room_id, user["id"], lock=True)
    statement = messages.delete().where(C.meeting == row.id, C.sequence == sequence)
    if member:
        statement = statement.where(C.sender == member.id)
    if not (await db.execute(statement)).rowcount:
        raise HTTPException(404, "Сообщение не найдено.")
    await db.commit()
