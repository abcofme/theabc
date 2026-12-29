"""Личный список заявок. Профиль определяет сервер по сессии браузера."""

from datetime import datetime
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, MetaData, String, Table, Uuid, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import require_same_origin, validate_twa_data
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


class Lead(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=80)
    topic: str = Field(default="", max_length=160)
    stage: Literal["Новая", "В работе", "Завершена"] = "Новая"
    date: str = Field(default="", pattern=r"^(?:20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2})?$")
    todo: str = Field(default="", max_length=160)
    note: str = Field(default="", max_length=280)

    @field_validator("date")
    @classmethod
    def valid_date(cls, value):
        if value:
            datetime.strptime(value, "%Y-%m-%dT%H:%M")
        return value

    @field_validator("*")
    @classmethod
    def valid_text(cls, value):
        if isinstance(value, str) and "\x00" in value:
            raise ValueError("Недопустимый символ")
        return value


class EditLead(Lead):
    revision: int = Field(ge=1, strict=True)


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/api/cabinet", dependencies=[Depends(private)])
columns = (leads.c.id, leads.c.revision, *(leads.c[key] for key in Lead.model_fields))


@router.get("")
async def list_leads(user: dict = Depends(validate_twa_data), db: AsyncSession = Depends(get_session)):
    rows = await db.execute(select(*columns).where(leads.c.owner_id == user["id"])
                            .order_by(leads.c.created_at.desc(), leads.c.id))
    return [dict(row) for row in rows.mappings()]


@router.post("", dependencies=[Depends(require_same_origin)], status_code=201)
async def create_lead(data: Lead, user: dict = Depends(validate_twa_data), db: AsyncSession = Depends(get_session)):
    result = await db.execute(leads.insert().values(owner_id=user["id"], **data.model_dump()).returning(*columns))
    row = dict(result.mappings().one())
    await db.commit()
    return row


async def checked_row(db: AsyncSession, owner: int, lead_id: UUID, revision: int):
    # Удаление и правка в другой вкладке не должны терять изменения.
    match = (leads.c.owner_id == owner) & (leads.c.id == lead_id)
    current = await db.scalar(select(leads.c.revision).where(match).with_for_update())
    if current is None:
        raise HTTPException(404, "Заявка не найдена.")
    if current != revision:
        raise HTTPException(409, "Заявка уже изменилась. Открой её заново.")
    return match


@router.put("/{lead_id}", dependencies=[Depends(require_same_origin)])
async def edit_lead(lead_id: UUID, data: EditLead, user: dict = Depends(validate_twa_data),
                    db: AsyncSession = Depends(get_session)):
    match = await checked_row(db, user["id"], lead_id, data.revision)
    values = data.model_dump()
    values["revision"] += 1
    result = await db.execute(leads.update().where(match).values(**values).returning(*columns))
    row = dict(result.mappings().one())
    await db.commit()
    return row


@router.delete("/{lead_id}", dependencies=[Depends(require_same_origin)], status_code=204)
async def remove_lead(lead_id: UUID, revision: int = Query(ge=1), user: dict = Depends(validate_twa_data),
                      db: AsyncSession = Depends(get_session)):
    match = await checked_row(db, user["id"], lead_id, revision)
    await db.execute(leads.delete().where(match))
    await db.commit()
