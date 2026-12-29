"""Данные кабинета и встреч. Создаются только при старте /test/."""
from uuid import uuid4

from sqlalchemy import (
    BigInteger, Column, DateTime, ForeignKey, Integer, MetaData, String, Table, UniqueConstraint, Uuid, func,
)

from backend.database.models import User

schema = MetaData()
leads = Table(
    "cabinet_leads", schema,
    Column("id", Uuid, primary_key=True, default=uuid4),
    Column("owner_id", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
    Column("created_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
    Column("revision", Integer, default=1, nullable=False),
    Column("name", String(80), nullable=False),
    Column("topic", String(160), nullable=False),
    Column("stage", String(16), nullable=False),
    Column("date", String(16), nullable=False),
    Column("todo", String(160), nullable=False),
    Column("note", String(280), nullable=False),
)

meetings = Table(
    "cabinet_meetings", schema,
    Column("id", Uuid, primary_key=True, default=uuid4),
    Column("owner", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
    Column("token", String(32), unique=True),  # Отзывается после первой личной заявки или закрытия набора.
    Column("kind", String(8), nullable=False),
    Column("host", String(48), nullable=False),
    Column("title", String(80), nullable=False),
    Column("date", String(16), nullable=False),
    Column("sequence", Integer, default=0, nullable=False),
)

participants = Table(
    "cabinet_participants", schema,
    Column("id", Uuid, primary_key=True, default=uuid4),
    Column("meeting", Uuid, ForeignKey(meetings.c.id, ondelete="CASCADE"), nullable=False),
    Column("account", BigInteger, ForeignKey(User.id, ondelete="CASCADE"), index=True, nullable=False),
    Column("lead", Uuid, ForeignKey(leads.c.id, ondelete="CASCADE"), unique=True, nullable=False),
    Column("alias", String(48), nullable=False),
    Column("stage", String(12), nullable=False),
    Column("since", Integer, nullable=True),
    UniqueConstraint("meeting", "account"),
)

messages = Table(
    "cabinet_messages", schema,
    Column("meeting", Uuid, ForeignKey(meetings.c.id, ondelete="CASCADE"), primary_key=True),
    Column("sequence", Integer, primary_key=True),
    # Только владелец может писать от имени ведущего (sender IS NULL).
    Column("sender", Uuid, ForeignKey(participants.c.id, ondelete="CASCADE"), nullable=True),
    Column("body", String(1200), nullable=False),
    Column("sent_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
)
