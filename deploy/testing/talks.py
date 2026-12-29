"""Одна выбранная карточка для двоих. Содержание дневника сюда не передаётся."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import BigInteger, Column, ForeignKey, MetaData, SmallInteger, String, Table, case, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.routers.pair_cards import memberships
from backend.api.security import require_same_origin
from backend.database.models import Friendship

schema = MetaData()
talks = Table(
    "test_talks", schema,
    Column("friendship_id", BigInteger, ForeignKey(Friendship.id, ondelete="CASCADE"), primary_key=True),
    Column("topic", String(16), primary_key=True),
    Column("depth", SmallInteger, primary_key=True),
    Column("asked_by", BigInteger, nullable=False),
    Column("state", String(12), nullable=False),
    Column("first", String(1000)), Column("second", String(1000)),
    Column("first_focus", String(12)), Column("second_focus", String(12)),
)


class Card(BaseModel):
    # Это стабильные идентификаторы редакторских вопросов в conversationDeck.js.
    model_config = ConfigDict(extra="forbid")
    topic: Literal["care", "everyday", "friendship", "future", "memories"]
    depth: int = Field(strict=True, ge=0, le=2)


class Choice(Card):
    action: Literal["offer", "accept", "pass"]


class Reply(Card):
    action: Literal["answer"]
    answer: Annotated[str, StringConstraints(strict=True, strip_whitespace=True, min_length=1, max_length=1000,
                                             pattern=r"^[^\x00]+$")]
    focus: Literal["care", "pause", "freedom", "clarity", "closeness", "other"]


def key(fid, card):
    return {"friendship_id": fid, "topic": card.topic, "depth": card.depth}


async def offer(session, fid, uid, card):
    """Только под блокировкой Friendship. Повторный выбор не сбрасывает отказ или ответы."""
    if card is None:
        return
    row = key(fid, card)
    if not await session.scalar(select(talks.c.state).filter_by(**row)):
        await session.execute(talks.insert().values(**row, asked_by=uid, state="offered"))


async def visible(session, uid, fids, *, details=False):
    """Общий список не содержит ни ответов, ни меток. На отдельной карточке виден свой ответ."""
    result = {fid: [] for fid in fids}
    if not result:
        return result
    t = talks.c
    asker = t.asked_by == uid
    both = t.first.is_not(None) & t.second.is_not(None) & (t.state == "accepted")
    cols = [
        t.friendship_id, t.topic, t.depth, t.state, asker.label("sent"),
        case((asker, t.first.is_not(None)), else_=t.second.is_not(None)).label("answered"),
        both.label("opened"),
    ]
    if details:
        # Чужие ответы и приоритеты до взаимного обмена не извлекаются даже из БД.
        for first, second, suffix in [(t.first, t.second, ""), (t.first_focus, t.second_focus, "_focus")]:
            cols.extend([
                case((asker, first), else_=second).label("mine" + suffix),
                case((both, case((asker, second), else_=first))).label("other" + suffix),
            ])
    rows = (await session.execute(select(*cols).where(t.friendship_id.in_(fids)).order_by(t.topic, t.depth))).mappings()
    for row in rows:
        item = dict(row)
        result[item.pop("friendship_id")].append(item)
    return result


async def change(session, fid, uid, req):
    if req.action == "offer":
        return await offer(session, fid, uid, req)
    fields = key(fid, req)
    row = (await session.execute(select(talks.c.state, talks.c.asked_by).filter_by(**fields))).first()
    if not row:
        raise HTTPException(404, "Вопрос не найден.")
    sent = row.asked_by == uid
    if req.action in {"accept", "pass"}:
        if sent:
            raise HTTPException(403, "Только приглашённый решает, участвовать ли в разговоре.")
        if row.state == "accepted":
            if req.action == "accept":
                return
            raise HTTPException(409, "Вы уже приняли вопрос.")
        # После отказа не храним первый ответ. Снова открыть вопрос вправе только получатель.
        updates = {"state": "accepted"} if req.action == "accept" else {
            "state": "passed", "first": None, "first_focus": None,
        }
    else:
        if row.state != "accepted" and not (sent and row.state == "offered"):
            raise HTTPException(409, "Сначала нужно принять вопрос.")
        column = "first" if sent else "second"
        focus = column + "_focus"
        existing = (await session.execute(select(talks.c[column], talks.c[focus]).filter_by(**fields))).one()
        if existing[0] is not None:
            if tuple(existing) == (req.answer, req.focus):
                return
            raise HTTPException(409, "Ответ уже сохранён.")
        updates = {column: req.answer, focus: req.focus}
    await session.execute(talks.update().filter_by(**fields).values(**updates))


def router(account):
    routes = APIRouter(prefix="/talks")

    async def member(
        response: Response, friendship_id: Annotated[int, Path(gt=0, le=2**63 - 1)],
        user: dict = Depends(account), session: AsyncSession = Depends(get_session),
    ):
        response.headers["Cache-Control"] = "private, no-store"
        uid = user["id"]
        # Один замок с принятием приглашения и удалением дружбы. Вторая сторона тоже должна быть активна.
        fid = await session.scalar(
            memberships(uid, None).where(Friendship.id == friendship_id).with_for_update()
        )
        if fid is None:
            raise HTTPException(404, "Разговор недоступен.")
        return fid, uid

    @routes.get("/{friendship_id}")
    async def get_cards(link=Depends(member), session: AsyncSession = Depends(get_session)):
        fid, uid = link
        return (await visible(session, uid, [fid], details=True))[fid]

    @routes.post("/{friendship_id}", dependencies=[Depends(require_same_origin)])
    async def save(req: Choice | Reply, link=Depends(member), session: AsyncSession = Depends(get_session)):
        fid, uid = link
        await change(session, fid, uid, req)
        result = await get_cards(link, session)
        await session.commit()
        return result

    return routes
