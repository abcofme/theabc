from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.analysis_results import has_test_result
from backend.api.common import get_session
from backend.api.security import validate_twa_data
from backend.bonuses import available_test_bonus, award_test_bonus, test_history
from backend.database.models import Test, Question, Answer, Progress, ProgressLog
from backend.database.patterns.result import result_for_points
from backend.diary_questions import diary_questions
from backend.telegram.views.hardcoded_tests import get_hardcoded_test_result
from backend.progress import lock_user_progress, save_test_progress
from settings import settings

router = APIRouter()


class SubmitTestRequest(BaseModel):
    answer_ids: List[int]


async def _has_current_result(session, user_id, test_id):
    latest = await session.scalar(
        select(Progress).where(Progress.test_id == test_id, Progress.user_id == user_id)
        .order_by(Progress.created_at.desc(), Progress.id.desc()).limit(1)
    )
    return latest is not None and has_test_result(latest.hardcode_value, latest.value)


@router.get("/api/tests/{test_id}")
async def get_test_details(
    test_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    query = select(Test).options(
        selectinload(Test.questions).selectinload(Question.answers),
        selectinload(Test.category)
    ).where(Test.id == test_id)
    test = (await session.execute(query)).scalar_one_or_none()
    
    if not test:
        raise HTTPException(status_code=404, detail="Тест не найден")
    
    user_id = user_data.get("id")

    passed = await _has_current_result(session, user_id, test_id)
    bonus = None if passed else await available_test_bonus(session, user_id, test_id, len(test.questions))
    
    return {
        "id": test.id,
        "name": test.name,
        "description": test.description,
        "passed": passed,
        "bonus": bonus,
        "questions": [
            {
                "id": q.id,
                "name": q.name,
                "answers": [
                    {
                        "id": a.id,
                        "name": a.name,
                    } for a in q.answers
                ]
            } for q in test.questions
        ]
    }

@router.post("/api/tests/{test_id}/submit")
async def submit_test(
    test_id: int,
    payload: SubmitTestRequest,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    try:
        user_id = user_data.get("id")
        await lock_user_progress(session, user_id)
        if await _has_current_result(session, user_id, test_id):
            return {"result": "Вы уже прошли этот тест.", "bonus_amount": 0, "saved": False, "first_test": False}
        
        query = select(Test).options(selectinload(Test.category)).where(Test.id == test_id).with_for_update(read=True)
        test = (await session.execute(query)).scalar_one_or_none()
        
        if not test:
            raise HTTPException(status_code=404, detail="Тест не найден")

        answers_query = select(Answer).where(Answer.id.in_(payload.answer_ids))
        answers = (await session.execute(answers_query)).scalars().all()
        question_ids = set((await session.scalars(select(Question.id).where(Question.test_id == test_id))).all())
        if (
            not question_ids
            or len(answers) != len(payload.answer_ids)
            or len(answers) != len(question_ids)
            or {answer.question_id for answer in answers} != question_ids
        ):
            raise HTTPException(status_code=422, detail="Нужен один ответ на каждый вопрос теста")
        
        result_obj = None
        if test.hardcode_test:
            if any(answer.hardcode_value is None for answer in answers):
                raise HTTPException(409, "Для этого теста не настроены ключи подсчёта")
            result_text = get_hardcoded_test_result(answers, test)
            progress = Progress(
                test_id=test_id,
                user_id=user_id,
                value=0,
                hardcode_value=result_text
            )
        else:
            points = sum((a.value or 0) for a in answers)
            result_obj = await session.scalar(result_for_points(test_id, points))

            progress = Progress(
                test_id=test_id,
                user_id=user_id,
                value=points
            )
            result_text = result_obj.name if result_obj and result_obj.name else "Результат не найден"
            
        history = await test_history(session, user_id)
        bonus_amount = await award_test_bonus(session, user_id, test_id, len(question_ids), history=history)
        save_test_progress(session, progress)
        await session.commit()

        if settings.POSTGRES_DB == "theabc_preview" and user_data.get("auth_provider") == "browser":
            from deploy.testing.guide import test_wording
            result_text = test_wording(result_text)
        return {
            "result": result_text, "bonus_amount": bonus_amount, "saved": True, "first_test": not history,
            "diary_questions": diary_questions(test_id, result_obj),
        }
    except HTTPException:
        raise
    except Exception as error:
        from loguru import logger
        logger.error("Test submission failed: {}", type(error).__name__)
        raise HTTPException(status_code=500, detail="Internal Error") from None

@router.delete("/api/tests/{test_id}/progress")
async def delete_test_progress(
    test_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")
    await lock_user_progress(session, user_id)
    deleted_dates = (await session.scalars(
        delete(Progress).where(Progress.test_id == test_id, Progress.user_id == user_id).returning(Progress.created_at)
    )).all()
    if deleted_dates:
        logged = await session.scalar(select(ProgressLog.id).where(
            ProgressLog.test_id == test_id, ProgressLog.user_id == user_id,
        ).limit(1))
        if logged is None:
            session.add(ProgressLog(user_id=user_id, test_id=test_id, created_at=min(deleted_dates)))
    await session.commit()
    return {"status": "ok"}

