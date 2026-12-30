"""Для /test/ используем только отдельный сервис ИИ и лимиты гостевого приложения."""
from fastapi import APIRouter, Depends, Request

from backend.api.common import get_session
from backend.api.routers.guide import Interest, questions_for, step
from backend.api.security import require_same_origin, validate_twa_data
from deploy.testing import guests
from deploy.testing.ember import _request

router = APIRouter(prefix="/api/guide", dependencies=[Depends(require_same_origin)])
router.post("/step/{entry_id}")(step)


@router.post("/questions")
async def questions(data: Interest, request: Request, user=Depends(validate_twa_data), session=Depends(get_session)):
    async def limit(owner, bucket):
        await guests.limit(request, bucket, 20, 90, 60)

    return await questions_for(
        data, user["id"], session, limit, lambda payload: _request(payload, "v1/chat/completions"),
    )
