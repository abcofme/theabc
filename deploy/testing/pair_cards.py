"""Стенд сохраняет существующие таблицы карточек и ограничение на тестовые логины."""

from contextlib import asynccontextmanager

from sqlalchemy import MetaData

from backend.api.routers import pair_cards
from backend.database import engine
from backend.database.models import pair_card_tables

schema = MetaData()
pairs, cards = pair_card_tables(schema, prefix="test_")


@asynccontextmanager
async def card_lifespan(app):
    async with engine.begin() as conn:
        await conn.run_sync(schema.create_all, checkfirst=True)
    yield


async def initial_role(session, friendship_id, role):
    await pair_cards.initial_role(session, friendship_id, role, pairs=pairs)


def pair_cards_router(account_ids):
    return pair_cards.pair_cards_router(account_ids, pairs=pairs, cards=cards)
