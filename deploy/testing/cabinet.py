"""Для кабинета проверки origin обязательны при любой записи на стенде."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy import MetaData

from backend.api.common import get_session as get_session
from backend.api.routers.cabinet import EditLead as EditLead, router as cabinet
from backend.api.security import require_same_origin, validate_twa_data as validate_twa_data
from backend.database.models import cabinet_tables

schema = MetaData()
cabinet_tables(schema)


def local_only(request: Request):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_same_origin(request)


router = APIRouter(dependencies=[Depends(local_only)])
router.include_router(cabinet)
