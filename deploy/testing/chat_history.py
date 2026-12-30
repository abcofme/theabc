"""Лента диалога отдельного профиля /test/. Черновики и записи в неё не копируются."""
import time
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import BigInteger, Column, ForeignKey, Index, MetaData, Table, Text, UniqueConstraint, Uuid, select

from backend.api.security import require_same_origin, validate_twa_data
from backend.database import async_session
from backend.database.models import User

router = APIRouter(prefix="/api/diary/conversation")
schema = MetaData()
turns = Table(
    "stand_diary_chat", schema,
    Column("id", BigInteger, primary_key=True),
    Column("owner", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), nullable=False),
    Column("message_id", Uuid, nullable=False),
    Column("words", Text, nullable=False),
    Column("reply", Text, nullable=False),
    Column("sent", BigInteger, nullable=False),
    Column("received", BigInteger, nullable=False),
    UniqueConstraint("owner", "message_id"),
    Index("stand_diary_chat_page", "owner", "id"),
)
PAGE_SIZE = 32
busy: set[int] = set()


def now_ms():
    return time.time_ns() // 1_000_000


def view(row):
    return {
        "id": row.id, "messageId": str(row.message_id), "mode": "chat",
        "words": row.words, "reply": row.reply, "sentAt": row.sent, "repliedAt": row.received,
    }


async def previous(owner: int, message_id: UUID, words: str):
    async with async_session() as db:
        row = (await db.execute(select(turns).where(
            turns.c.owner == owner, turns.c.message_id == message_id,
        ))).first()
    if row and row.words != words:
        raise HTTPException(409, "Это сообщение уже отправлено. Обнови чат.")
    return view(row) if row else None


async def append(owner: int, message_id: UUID, words: str, reply: str, sent: int):
    async with async_session.begin() as db:
        row = (await db.execute(turns.insert().values(
            owner=owner, message_id=message_id, words=words, reply=reply,
            sent=sent, received=now_ms(),
        ).returning(*turns.c))).one()
        return view(row)


async def recent(owner: int):
    """История для ответа не зависит от загруженной в браузере страницы."""
    async with async_session() as db:
        rows = (await db.execute(select(turns.c.words, turns.c.reply).where(
            turns.c.owner == owner,
        ).order_by(turns.c.id.desc()).limit(32))).all()
    return list(reversed(rows))


@router.get("")
async def history(response: Response, user: dict = Depends(validate_twa_data),
                  before: int | None = Query(None, ge=1, le=2**63 - 1)):
    response.headers["Cache-Control"] = "private, no-store"
    stmt = select(turns).where(turns.c.owner == user["id"])
    if before is not None:
        stmt = stmt.where(turns.c.id < before)
    async with async_session() as db:
        rows = (await db.execute(stmt.order_by(turns.c.id.desc()).limit(PAGE_SIZE + 1))).all()
    return {"turns": [view(row) for row in reversed(rows[:PAGE_SIZE])], "more": len(rows) > PAGE_SIZE}


@router.delete("", dependencies=[Depends(require_same_origin)])
async def clear(response: Response, user: dict = Depends(validate_twa_data)):
    response.headers["Cache-Control"] = "private, no-store"
    uid = user["id"]
    if uid in busy:
        raise HTTPException(409, "Дождись ответа в чате и попробуй снова.")
    busy.add(uid)
    try:
        async with async_session.begin() as db:
            await db.execute(turns.delete().where(turns.c.owner == uid))
    finally:
        busy.discard(uid)
    return {"ok": True}
