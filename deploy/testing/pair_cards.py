"""Парные карточки только для закрытого стенда. Удаление дружбы удаляет и ответы."""

from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import (
    BigInteger, CheckConstraint, Column, ForeignKey, MetaData, SmallInteger, String, Table,
    and_, case, func, or_, select,
)
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import require_same_origin, validate_twa_data
from backend.database import engine
from backend.database.models import Friendship, User

Role = Literal["friend", "partner"]
QUESTION_COUNT = 20
COMMON = ("memories", "dreams", "everyday")
DECKS = {
    "friend": (*COMMON, "friendship", "adventures"),
    "partner": (*COMMON, "care", "future", "trust"),
}

# Отдельная MetaData, чтобы эти таблицы не вошли в миграции основного приложения.
schema = MetaData()
pairs = Table(
    "test_card_pairs", schema,
    Column("friendship_id", BigInteger, ForeignKey(Friendship.id, ondelete="CASCADE"), primary_key=True),
    Column("role", String(12), nullable=False),
    CheckConstraint("role IN ('friend', 'partner')"),
)
cards = Table(
    "test_pair_cards", schema,
    Column("friendship_id", BigInteger, ForeignKey(pairs.c.friendship_id, ondelete="CASCADE"), primary_key=True),
    Column("deck", String(32), primary_key=True),
    Column("slot", SmallInteger, primary_key=True),
    # Стороны соответствуют неизменному порядку user_id, friend_id в принятой заявке.
    Column("sender", String(1000)),
    Column("recipient", String(1000)),
    CheckConstraint("slot >= 0 AND slot < 20"),
)


@asynccontextmanager
async def card_lifespan(app):
    async with engine.begin() as conn:
        await conn.run_sync(schema.create_all, checkfirst=True)
    yield


class RoleChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Role
    previous: Role | None


class Answer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    index: int = Field(strict=True, ge=0, lt=QUESTION_COUNT)
    answer: Annotated[str, StringConstraints(strict=True, strip_whitespace=True, min_length=1, max_length=1000,
                                          pattern=r"^[^\x00]+$")]


async def initial_role(session, friendship_id, role):
    # Вызов внутри транзакции с заблокированной строкой Friendship.
    if role not in DECKS:
        raise HTTPException(422, "Выбери друга или партнёра.")
    if not await session.scalar(select(pairs.c.role).where(pairs.c.friendship_id == friendship_id)):
        await session.execute(pairs.insert().values(friendship_id=friendship_id, role=role))


def memberships(uid, account_ids):
    active = select(User.id).where(User.id.in_(account_ids), User.banned.is_not(True))
    return select(Friendship.id, Friendship.user_id).where(
        Friendship.status == "accepted", Friendship.user_id != Friendship.friend_id,
        or_(Friendship.user_id == uid, Friendship.friend_id == uid),
        Friendship.user_id.in_(active), Friendship.friend_id.in_(active),
    )


async def summary(session, fid, role, mine, other):
    decks = {d: {"mine": 0, "other": 0, "opened": 0} for d in DECKS.get(role, ())}
    if decks:
        rows = await session.execute(select(
            cards.c.deck, func.count(mine), func.count(other),
            func.count().filter(mine.is_not(None), other.is_not(None)),
        ).where(cards.c.friendship_id == fid, cards.c.deck.in_(decks)).group_by(cards.c.deck))
        for deck, own, theirs, opened in rows:
            decks[deck] = {"mine": own, "other": theirs, "opened": opened}
    return {"role": role, "decks": decks}


def check_deck(role, expected, deck):
    if expected != role:
        raise HTTPException(409, "Формат изменился. Открой карточки заново.")
    if deck not in DECKS[role]:
        raise HTTPException(404, "Этой темы здесь нет.")


async def deck_state(session, fid, role, deck, mine, other):
    # Скрытый текст даже не загружаем из базы. До встречного ответа клиенту
    # доступен лишь флаг наличия ответа на этот конкретный вопрос.
    rows = await session.execute(select(
        cards.c.slot, mine, case((mine.is_not(None), other)),
        and_(mine.is_(None), other.is_not(None)),
    ).where(cards.c.friendship_id == fid, cards.c.deck == deck))
    answers = [{"mine": None, "other": None, "waiting": False} for _ in range(QUESTION_COUNT)]
    for index, own, revealed, waiting in rows:
        answers[index] = {"mine": own, "other": revealed, "waiting": waiting}
    return {"role": role, "answers": answers}


def pair_cards_router(account_ids):
    router = APIRouter(prefix="/api/pair-cards")

    def account(response: Response, user: dict = Depends(validate_twa_data)):
        if user["id"] not in account_ids:
            raise HTTPException(403)
        response.headers["Cache-Control"] = "private, no-store"
        return user["id"]

    async def pair(
        friendship_id: Annotated[int, Path(gt=0, le=2**63 - 1)],
        uid: int = Depends(account), session: AsyncSession = Depends(get_session),
    ):
        # Один замок на пару для создания роли, смены формата, двух одновременных
        # ответов и удаления связи. Роль читаем после получения блокировки.
        membership = await session.scalar(
            memberships(uid, account_ids).where(Friendship.id == friendship_id)
            .with_only_columns(Friendship.user_id).with_for_update()
        )
        if membership is None:
            raise HTTPException(404, "Связь недоступна.")
        role = await session.scalar(select(pairs.c.role).where(pairs.c.friendship_id == friendship_id))
        sides = (cards.c.sender, cards.c.recipient)
        mine, other = sides if membership == uid else reversed(sides)
        return friendship_id, role, mine, other

    @router.get("")
    async def all_pairs(uid: int = Depends(account), session: AsyncSession = Depends(get_session)):
        links = memberships(uid, account_ids).subquery()
        visible = or_(*(and_(pairs.c.role == role, cards.c.deck.in_(decks)) for role, decks in DECKS.items()))
        waiting = case(
            (links.c.user_id == uid, and_(cards.c.sender.is_(None), cards.c.recipient.is_not(None))),
            else_=and_(cards.c.recipient.is_(None), cards.c.sender.is_not(None)),
        )
        rows = await session.execute(
            select(links.c.id, pairs.c.role, func.count().filter(waiting, visible))
            .select_from(links).join(pairs, pairs.c.friendship_id == links.c.id)
            .outerjoin(cards, cards.c.friendship_id == links.c.id).group_by(links.c.id, pairs.c.role)
        )
        return {"pairs": {str(fid): {"role": role, "waiting": count} for fid, role, count in rows}}

    @router.get("/{friendship_id}")
    async def details(link=Depends(pair), session: AsyncSession = Depends(get_session)):
        return await summary(session, *link)

    @router.post("/{friendship_id}/role", dependencies=[Depends(require_same_origin)])
    async def set_role(req: RoleChange, link=Depends(pair), session: AsyncSession = Depends(get_session)):
        fid, role, mine, other = link
        if role != req.role:
            if role != req.previous:
                raise HTTPException(409, "Формат уже изменился. Обнови список друзей.")
            if role is None:
                await initial_role(session, fid, req.role)
            else:
                await session.execute(pairs.update().where(pairs.c.friendship_id == fid).values(role=req.role))
        result = await summary(session, fid, req.role, mine, other)
        await session.commit()
        return result

    @router.get("/{friendship_id}/decks/{deck}")
    async def deck_info(deck: str, role: Role, link=Depends(pair), session: AsyncSession = Depends(get_session)):
        fid, current, mine, other = link
        check_deck(current, role, deck)
        return await deck_state(session, fid, role, deck, mine, other)

    @router.post("/{friendship_id}/decks/{deck}", dependencies=[Depends(require_same_origin)])
    async def answer(
        deck: str, role: Role, req: Answer, link=Depends(pair), session: AsyncSession = Depends(get_session),
    ):
        fid, current, mine, other = link
        check_deck(current, role, deck)
        key = {"friendship_id": fid, "deck": deck, "slot": req.index}
        existing = (await session.execute(select(mine).filter_by(**key))).first()
        if existing is None:
            await session.execute(cards.insert().values(**key, **{mine.name: req.answer}))
        elif existing[0] is None:
            await session.execute(cards.update().filter_by(**key).values({mine: req.answer}))
        elif existing[0] != req.answer:
            raise HTTPException(409, "Ответ на этот вопрос уже сохранён.")
        result = await deck_state(session, fid, role, deck, mine, other)
        await session.commit()
        return result

    return router
