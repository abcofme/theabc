"""Личный список заявок. Профиль определяет сервер по сессии браузера."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.security import require_same_origin, validate_twa_data
from deploy.testing.cabinet_tables import leads, participants, schema as schema
from deploy.testing.consultations import router as consultations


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
router.include_router(consultations)
columns = (leads.c.id, leads.c.revision, *(leads.c[key] for key in Lead.model_fields))


@router.get("")
async def list_leads(user: dict = Depends(validate_twa_data), db: AsyncSession = Depends(get_session)):
    rows = await db.execute(select(*columns, participants.c.meeting, participants.c.stage.label("registration"))
                            .outerjoin(participants, participants.c.lead == leads.c.id).where(leads.c.owner_id == user["id"])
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
    if await db.scalar(select(participants.c.id).where(participants.c.lead == lead_id)):
        # Заметки и рабочий статус видны только ведущему. Имя и время берём из записи на встречу.
        for key in ("name", "date"):
            values.pop(key)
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
