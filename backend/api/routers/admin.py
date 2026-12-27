import time
import uuid
from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import UUID4, AliasChoices, BaseModel, Field, StringConstraints, ValidationError, model_validator
from sqlalchemy import delete, select, func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from backend.admin_stats import collect_stats, stats_period, test_catalog
from backend.api.common import AI_MODEL, ai_endpoint, get_session, require_admin
from backend.api.security import validate_twa_data
from backend.database.models import (
    User, Test, Category, Question, Answer, Result, TrackingLink, AdminAlert, TokenMovement,
)

router = APIRouter()

# Одноразовые токены для скачивания выгрузки тестов: {token: {test_ids, expires_at}}
_export_tokens: dict = {}


class AccessTarget(BaseModel):
    username_or_id: str


async def resolve_target(session, identifier: str, expected_id: int | None = None, *, lock=False):
    value = identifier.strip()
    # У браузерного аккаунта нет username, а ID отрицательный.
    digits = value.removeprefix("-")
    if digits.isascii() and digits.isdigit():
        user_id = int(value) if len(digits) <= 19 else None
        if not user_id or not -(2**63) <= user_id < 2**63:
            raise HTTPException(422, "Проверьте ID пользователя")
        condition = User.id == user_id
    else:
        username = value.removeprefix("@")
        if not username or not username.isascii() or not username.replace("_", "a").isalnum():
            raise HTTPException(422, "Укажите @username или ID пользователя")
        condition = func.lower(User.username) == username.lower()

    query = select(User).where(condition).order_by(User.id).limit(2)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    matches = (await session.execute(query)).scalars().all()
    if not matches:
        raise HTTPException(404, "Пользователь не найден")
    if len(matches) > 1:
        raise HTTPException(409, "Найдено несколько аккаунтов. Укажите Telegram ID")
    user = matches[0]
    if expected_id is not None and user.id != expected_id:
        raise HTTPException(409, "Получатель изменился. Проверьте аккаунт ещё раз")
    return user


def target_info(user):
    return {
        "id": str(user.id),
        "name": " ".join(filter(None, (user.tg_first_name, user.tg_last_name))),
        "username": user.username,
        "balance": user.balance,
        "premium_until": user.premium_until.isoformat() + "Z" if user.premium_until else None,
    }


@router.post("/api/admin/access-target")
async def access_target(req: AccessTarget, user_data: dict = Depends(validate_twa_data),
                        session: AsyncSession = Depends(get_session)):
    await require_admin(user_data, session)
    return target_info(await resolve_target(session, req.username_or_id))


class GrantLeavesRequest(AccessTarget):
    grant_id: UUID4
    expected_id: int
    amount: int = Field(strict=True, gt=0, lt=2**31)


@router.post("/api/admin/grant-leaves")
async def admin_grant_leaves(req: GrantLeavesRequest, user_data: dict = Depends(validate_twa_data),
                             session: AsyncSession = Depends(get_session)):
    admin = await require_admin(user_data, session)
    user = await resolve_target(session, req.username_or_id, req.expected_id, lock=True)
    # Бонус и баланс фиксируем вместе. Повтор после потери ответа не меняет баланс.
    movement_id = await session.scalar(
        insert(TokenMovement).values(user_id=user.id, kind="bonus", amount=req.amount,
                                     grant_id=req.grant_id, granted_by=admin.id)
        .on_conflict_do_nothing(index_elements=[TokenMovement.grant_id], index_where=TokenMovement.grant_id.is_not(None))
        .returning(TokenMovement.id)
    )
    if movement_id is None:
        previous = await session.scalar(select(TokenMovement).where(TokenMovement.grant_id == req.grant_id))
        # Повтор запроса, отправленного до пересчёта, содержит прежнее количество листиков.
        original_amount = previous.amount_before_exchange if previous.amount_before_exchange is not None else previous.amount
        if (previous.granted_by, previous.user_id, original_amount) != (admin.id, user.id, req.amount):
            raise HTTPException(409, "Этот номер начисления уже используется")
        return {"target": target_info(user), "credited": False}
    if user.balance + req.amount >= 2**31:
        raise HTTPException(422, "Сумма превышает допустимый баланс. Уменьшите количество листиков")
    user.balance += req.amount
    await session.commit()
    return {"target": target_info(user), "credited": True}


class AdminGrantRequest(BaseModel):
    target_username: str
    grant_type: Literal["premium", "career"]
    expected_id: int | None = None


@router.post("/api/admin/grant")
async def admin_grant_access(req: AdminGrantRequest, user_data: dict = Depends(validate_twa_data),
                             session: AsyncSession = Depends(get_session)):
    await require_admin(user_data, session)
    user = await resolve_target(session, req.target_username, req.expected_id, lock=True)
    if req.grant_type == "premium":
        user.premium_until = max(user.premium_until or datetime.min, datetime(2099, 1, 1))
    else:
        user.has_career_access = True
    await session.commit()
    return {"status": "success", "target": target_info(user)}


class AdminRevokeRequest(BaseModel):
    target_username: str
    revoke_type: Literal["premium", "career"]
    expected_id: int | None = None


@router.post("/api/admin/revoke")
async def admin_revoke_access(req: AdminRevokeRequest, user_data: dict = Depends(validate_twa_data),
                              session: AsyncSession = Depends(get_session)):
    await require_admin(user_data, session)
    user = await resolve_target(session, req.target_username, req.expected_id, lock=True)
    if req.revoke_type == "premium":
        user.premium_until = None
    else:
        user.has_career_access = False
    await session.commit()
    return {"status": "success", "target": target_info(user)}


@router.get("/api/admin/stats")
async def get_admin_stats(
    start_date: str | None = None,
    end_date: str | None = None,
    unique: bool = False,
    period: Literal["today", "week", "month", "all", "custom"] | None = None,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    await require_admin(user_data, session)
    try:
        dates, bounds = stats_period(period, start_date, end_date)
    except OverflowError as exc:
        raise HTTPException(status_code=422, detail="Проверьте даты начала и окончания периода") from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    stats = await collect_stats(session, *bounds, unique)
    return {**stats, "start_date": dates[0], "end_date": dates[1]}


@router.get("/api/admin/test_catalog")
async def get_admin_test_catalog(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    await require_admin(user_data, session)
    return await test_catalog(session)


NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Points = Annotated[int, Field(ge=-(2**31), lt=2**31)]


class AnswerCreate(BaseModel):
    id: int | None = None
    name: NonBlank = Field(validation_alias=AliasChoices("name", "text"))
    value: Points


class QuestionCreate(BaseModel):
    id: int | None = None
    name: NonBlank = Field(validation_alias=AliasChoices("name", "text"))
    answers: list[AnswerCreate] = Field(min_length=2)

    @model_validator(mode="after")
    def distinct_answers(self):
        if len({a.name.casefold() for a in self.answers}) != len(self.answers):
            raise ValueError("Варианты ответа должны различаться")
        return self


class ResultCreate(BaseModel):
    name: NonBlank
    range_from: Points
    range_to: Points | None = None

    @model_validator(mode="after")
    def ordered_range(self):
        if self.range_to is not None and self.range_from > self.range_to:
            raise ValueError("Проверьте границы интервала")
        return self


class TestCreate(BaseModel):
    name: NonBlank = Field(max_length=100)
    description: str | None = None
    category_id: int = Field(gt=0, lt=2**63)
    questions: list[QuestionCreate] = Field(min_length=1)
    results: list[ResultCreate]


class GrantDemoRequest(AccessTarget):
    days: int = Field(default=7, ge=1, le=3650)
    expected_id: int | None = None


@router.post("/api/admin/grant_demo")
async def admin_grant_demo(request: GrantDemoRequest, user_data: dict = Depends(validate_twa_data),
                           session: AsyncSession = Depends(get_session)):
    await require_admin(user_data, session)
    user = await resolve_target(session, request.username_or_id, request.expected_id, lock=True)
    until = datetime.utcnow() + timedelta(days=request.days)
    user.premium_until = max(user.premium_until or datetime.min, until)
    await session.commit()
    return {"status": "ok", "target": target_info(user)}


class AITestImportRequest(BaseModel):
    raw_text: NonBlank
    category_id: int = Field(gt=0, lt=2**63)

@router.post("/api/admin/tests/ai-import")
async def ai_import_test(
    request: AITestImportRequest,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    import httpx, json as _json

    await require_admin(user_data, session)

    raw_text = request.raw_text
    ai_url, ai_token = ai_endpoint()
    if not ai_url or not ai_token:
        raise HTTPException(status_code=500, detail="AI сервис не настроен")

    prompt = f"""Ты — ассистент по извлечению данных психологических тестов.
Из сырого текста ниже извлеки структуру теста и верни ТОЛЬКО валидный JSON без каких-либо пояснений.

Формат JSON:
{{
  "name": "Название теста",
  "description": "Краткое описание теста (если есть, иначе пустая строка)",
  "questions": [
    {{
      "text": "Текст вопроса",
      "answers": [
        {{"text": "Текст варианта ответа", "value": 1}},
        {{"text": "Текст варианта ответа", "value": 2}}
      ]
    }}
  ],
  "results": [
    {{
      "range_from": 0,
      "range_to": 10,
      "name": "Полный текст интерпретации для данного диапазона баллов"
    }}
  ]
}}

Правила:
- value в answers — это целое число (балл за данный ответ)
- range_from и range_to оба ВКЛЮЧИТЕЛЬНО (например, диапазон 0–9 означает range_from=0, range_to=9)
- Диапазоны не должны перекрываться и должны покрывать все возможные суммы баллов
- Если диапазонов нет — results = []
- Верни ТОЛЬКО JSON, без markdown, без объяснений

Сырой текст теста:
{raw_text}"""

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                ai_url,
                headers={"Authorization": f"Bearer {ai_token}", "Content-Type": "application/json"},
                json={"model": AI_MODEL, "messages": [{"role": "user", "content": prompt}]}
            )
            resp.raise_for_status()
            choice = resp.json()["choices"][0]
            if choice.get("finish_reason") not in (None, "stop", "end_turn"):
                raise HTTPException(422, "ИИ вернул неполный тест")
            ai_content = choice["message"]["content"].strip()
    except HTTPException:
        raise
    except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError, AttributeError) as error:
        raise HTTPException(502, "Не удалось получить тест от ИИ") from error

    try:
        data = _json.loads(ai_content.replace("```json", "").replace("```", "").strip())
        payload = TestCreate.model_validate({**data, "category_id": request.category_id})
    except (ValidationError, TypeError, ValueError) as error:
        raise HTTPException(422, "Проверьте вопросы, варианты ответов и интервалы результатов") from error
    test = await save_new_test(session, payload, free=False)
    return {
        "status": "ok", "test_id": test.id, "test_name": payload.name,
        "questions_count": len(payload.questions), "results_count": len(payload.results),
    }


@router.get("/api/admin/tests/export")
async def export_tests(
    test_ids: str = "",
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)

    # Clean expired tokens
    now = time.time()
    expired = [k for k, v in _export_tokens.items() if v["expires_at"] < now]
    for k in expired:
        del _export_tokens[k]

    token = str(uuid.uuid4())
    _export_tokens[token] = {
        "test_ids": test_ids,
        "expires_at": now + 120  # valid 2 minutes
    }
    return {"token": token}

@router.get("/api/admin/tests/export/download")
async def download_export_by_token(
    token: str,
    session: AsyncSession = Depends(get_session)
):
    from fastapi.responses import PlainTextResponse
    import datetime as dt

    entry = _export_tokens.pop(token, None)
    if not entry or entry["expires_at"] < time.time():
        raise HTTPException(status_code=403, detail="Токен недействителен или истёк")

    test_ids = entry["test_ids"]
    if test_ids:
        ids = [int(i) for i in test_ids.split(",") if i.strip().isdigit()]
        query = select(Test).options(
            selectinload(Test.questions).selectinload(Question.answers),
            selectinload(Test.results)
        ).where(Test.id.in_(ids))
    else:
        query = select(Test).options(
            selectinload(Test.questions).selectinload(Question.answers),
            selectinload(Test.results)
        )

    tests = (await session.execute(query)).scalars().all()

    lines = []
    for test in tests:
        lines.append(f"{'='*60}")
        lines.append(f"ТЕСТ: {test.name}")
        if test.description:
            lines.append(f"Описание: {test.description}")
        lines.append("")
        if test.results:
            lines.append("--- ИНТЕРПРЕТАЦИИ (баллы → результат) ---")
            for r in sorted(test.results, key=lambda x: x.range_from):
                lines.append(f"  [{r.range_from} – {r.range_to}] {r.name}")
            lines.append("")
        if test.questions:
            lines.append("--- ВОПРОСЫ И ВАРИАНТЫ ОТВЕТОВ ---")
            for i, q in enumerate(test.questions, 1):
                lines.append(f"  {i}. {q.name}")
                for a in sorted(q.answers, key=lambda x: x.value):
                    lines.append(f"       [{a.value}] {a.name}")
            lines.append("")

    content = "\n".join(lines)
    filename = f"tests_export_{dt.date.today()}.txt"
    return PlainTextResponse(
        content=content,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

@router.get("/api/admin/tests/{test_id}")
async def get_admin_test_details(
    test_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
        
    query = select(Test).options(
        selectinload(Test.questions).selectinload(Question.answers),
        selectinload(Test.results)
    ).where(Test.id == test_id)
    test = (await session.execute(query)).scalar_one_or_none()
    
    if not test:
        raise HTTPException(status_code=404, detail="Тест не найден")
        
    return {
        "id": test.id,
        "name": test.name,
        "description": test.description,
        "category_id": test.category_id,
        "fixed_questions": bool(test.hardcode_test),
        "results": [
            {
                "id": r.id,
                "name": r.name,
                "range_from": r.range_from,
                "range_to": r.range_to
            } for r in test.results
        ],
        "questions": [
            {
                "id": q.id,
                "name": q.name,
                "answers": [
                    {
                        "id": a.id,
                        "name": a.name,
                        "value": a.value
                    } for a in q.answers
                ]
            } for q in test.questions
        ]
    }

def add_questions(session, test_id, questions):
    for question in questions:
        session.add(Question(
            test_id=test_id, name=question.name,
            answers=[Answer(name=a.name, value=a.value) for a in question.answers],
        ))


def add_results(session, test_id, results):
    for result in results:
        session.add(Result(test_id=test_id, **result.model_dump()))


async def save_new_test(session, payload, *, free):
    if not await session.get(Category, payload.category_id):
        raise HTTPException(422, "Выберите существующую категорию")
    test = Test(name=payload.name, description=payload.description, category_id=payload.category_id, free=free)
    session.add(test)
    await session.flush()
    add_questions(session, test.id, payload.questions)
    add_results(session, test.id, payload.results)
    await session.commit()
    return test


@router.post("/api/admin/tests")
async def create_admin_test(
    payload: TestCreate,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
    test = await save_new_test(session, payload, free=True)
    return {"status": "ok", "test_id": test.id}


def same_questions(existing, proposed):
    if len(existing) != len(proposed):
        return False
    for old, new in zip(existing, proposed, strict=True):
        if new.id not in (None, old.id) or old.name.strip() != new.name or len(old.answers) != len(new.answers):
            return False
        for a, b in zip(old.answers, new.answers, strict=True):
            if b.id not in (None, a.id) or (a.name.strip(), a.value) != (b.name, b.value):
                return False
    return True


@router.put("/api/admin/tests/{test_id}")
async def update_admin_test(
    test_id: int,
    payload: TestCreate,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
    query = select(Test).where(Test.id == test_id).with_for_update().options(
        selectinload(Test.questions).selectinload(Question.answers), selectinload(Test.results),
    )
    test = (await session.execute(query)).scalar_one_or_none()
    if not test:
        raise HTTPException(404, "Тест не найден")
    if not await session.get(Category, payload.category_id):
        raise HTTPException(422, "Выберите существующую категорию")

    if not same_questions(test.questions, payload.questions):
        if test.hardcode_test:
            raise HTTPException(409, "У этого теста особый подсчёт. Структуру вопросов менять нельзя.")
        # New answer IDs invalidate partial attempts only when the actual questionnaire changes.
        question_ids = select(Question.id).where(Question.test_id == test_id)
        await session.execute(delete(Answer).where(Answer.question_id.in_(question_ids)))
        await session.execute(delete(Question).where(Question.test_id == test_id))
        add_questions(session, test_id, payload.questions)

    def intervals(results):
        return sorted((r.range_from, r.range_to if r.range_to is not None else 2**31, r.name or "") for r in results)

    if intervals(test.results) != intervals(payload.results):
        await session.execute(delete(Result).where(Result.test_id == test_id))
        add_results(session, test_id, payload.results)
    test.name = payload.name
    test.description = payload.description
    test.category_id = payload.category_id
    await session.commit()
    return {"status": "ok"}


@router.delete("/api/admin/tests/{test_id}")
async def delete_admin_test(
    test_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
    
    test = await session.get(Test, test_id)
    if not test:
        raise HTTPException(status_code=404, detail="Test not found")

    from sqlalchemy import delete as sa_delete
    from backend.database.models import Progress, Result, ProgressLog

    # Delete in correct FK order
    await session.execute(sa_delete(ProgressLog).where(ProgressLog.test_id == test_id))
    await session.execute(sa_delete(Progress).where(Progress.test_id == test_id))
    await session.execute(sa_delete(Result).where(Result.test_id == test_id))

    # Delete answers for all questions of this test
    from backend.database.models import Answer as Ans, Question as Q
    subq = select(Q.id).where(Q.test_id == test_id)
    await session.execute(sa_delete(Ans).where(Ans.question_id.in_(subq)))
    await session.execute(sa_delete(Q).where(Q.test_id == test_id))

    await session.delete(test)
    await session.commit()
    return {"status": "success"}


@router.get("/api/admin/tracking_links")
async def get_tracking_links(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
    
    links_query = select(TrackingLink).where(TrackingLink.partner_id.is_(None), TrackingLink.archived.is_(False))
    links_result = await session.execute(links_query)
    links = links_result.scalars().all()
    
    result = []
    for link in links:
        count_query = select(func.count(User.id)).where(User.tracking_link_id == link.id)
        count_result = await session.execute(count_query)
        clicks_count = count_result.scalar() or 0
        
        result.append({
            "id": link.id,
            "name": link.name,
            "code": link.code,
            "clicks_count": clicks_count
        })
    return result

@router.post("/api/admin/tracking_links")
async def create_tracking_link(
    data: dict,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    import random
    import string
    await require_admin(user_data, session)
        
    name = data.get("name")
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")
        
    code = ''.join(random.choices(string.ascii_letters + string.digits, k=10))
    
    new_link = TrackingLink(name=name, code=code)
    session.add(new_link)
    await session.commit()
    await session.refresh(new_link)
    
    return {"id": new_link.id, "name": new_link.name, "code": new_link.code, "clicks_count": 0}

@router.delete("/api/admin/tracking_links/{link_id}")
async def delete_tracking_link(
    link_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
        
    link = await session.get(TrackingLink, link_id)
    if not link or link.partner_id is not None:
        raise HTTPException(status_code=404, detail="Link not found")

    link.archived = True
    await session.commit()
    return {"status": "success"}


# Мониторинг: отчет о производительности и алерты (backend/performance.py, backend/alerts.py)
@router.get("/api/admin/performance")
async def get_performance(
    hours: int = 24,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    from backend.performance import report

    await require_admin(user_data, session)
    return await report(session, 168 if hours > 24 else 24)


@router.get("/api/admin/alerts")
async def get_alerts(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await require_admin(user_data, session)
    alerts = (await session.execute(select(AdminAlert).order_by(AdminAlert.last_at.desc()).limit(50))).scalars().all()
    unseen = await session.scalar(select(func.count()).select_from(AdminAlert).where(AdminAlert.seen.is_(False)))
    return {
        "unseen": unseen,
        "alerts": [{
            "id": a.id, "kind": a.kind, "title": a.title, "text": a.text, "count": a.count, "seen": a.seen,
            "created_at": a.created_at.isoformat() + "Z", "last_at": a.last_at.isoformat() + "Z",
        } for a in alerts],
    }


@router.post("/api/admin/alerts/seen")
async def mark_alerts_seen(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    from sqlalchemy import update

    await require_admin(user_data, session)
    await session.execute(update(AdminAlert).where(AdminAlert.seen.is_(False)).values(seen=True))
    await session.commit()
    return {"status": "success"}
