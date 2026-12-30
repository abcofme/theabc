"""На полигоне сравниваются только выбранные пользователем записи."""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.routers.values import ValuesRequest, preview, save_priority, save_report
from backend.api.security import validate_twa_data

router = APIRouter()
router.post('/api/diary/{entry_id}/priority')(save_priority)
router.get('/api/values')(preview)


@router.post('/api/values')
async def generate(req: ValuesRequest, user: dict = Depends(validate_twa_data),
                   db: AsyncSession = Depends(get_session)):
    return await save_report(req, user, db)
