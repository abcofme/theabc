from datetime import datetime, timedelta
from functools import cache

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from backend.analysis_results import has_test_result
from backend.diary_discussion import discussion_fields
from backend.diary_questions import diary_questions
from backend.api.common import get_session, is_admin, run_in_background
from backend.api.routers.ember import after_change
from backend.api.routers.guide import test_wording
from backend.api.security import validate_twa_data
from backend.app_activity import record_app_opening
from backend.billing import INTRO_DURATION, has_free_access, is_premium
from backend.dictation import trial_used as dictation_trial_used
from backend.bonuses import award, bonus_list, mark_seen
from backend.codex_access import codex_username
from backend.database.models import (
    User, Category, ContentLog, Progress, Result, PersonalityPortrait,
    DiaryEntry, BehavioralReport, CompatibilityReport, Friendship, PartnerAccount, Payment,
)
from backend.diary_streak import diary_streaks
from backend.friends import befriend, inviter_from_payload
from backend.portrait_content import read_portrait_metadata
from backend.pricing import (
    AI_PRICES, AUTORENEW_TERMS_VERSION, MAX_TOPUP_LEAVES, MIN_TOPUP_LEAVES, PREMIUM_PERIOD_DAYS,
    PREMIUM_GIFT_PRICES, PREMIUM_PRICE, RUBLES_PER_LEAF,
)
from backend.referrals import capture_referral
from settings import settings

router = APIRouter()


@cache
def schema_head():
    from alembic.config import Config
    from alembic.script import ScriptDirectory
    from paths import ALEMBIC_FILE

    return ScriptDirectory.from_config(Config(str(ALEMBIC_FILE))).get_current_head()


# Для мониторинга и healthcheck контейнера
@router.get("/api/health")
async def health(session: AsyncSession = Depends(get_session)):
    from sqlalchemy import text
    from backend.redis_db import async_redis

    version = (await session.execute(text("SELECT version_num FROM alembic_version"))).scalar_one_or_none()
    if version != schema_head() or not await async_redis.ping():
        raise HTTPException(503, "Service not ready")
    return {"status": "ok"}


# Аватарки: t.me в РФ и из российских ДЦ недоступен, поэтому берём фото через Bot API
# (бот ходит через ретранслятор), кэшируем в Redis и отдаём со своего домена.
AVATAR_TTL = 24 * 60 * 60
AVATAR_MISS_TTL = 6 * 60 * 60


async def _fetch_avatar(user_id: int) -> bytes | None:
    from io import BytesIO
    from backend.telegram.bot import bot

    photos = await bot.get_user_profile_photos(user_id=user_id, limit=1)
    if not photos.photos:
        return None
    sizes = photos.photos[0]
    # Наименьший размер не меньше 160px: аватар на экране до 80px, с запасом на ретину
    size = next((ps for ps in sizes if ps.width >= 160), sizes[-1])
    buf = await bot.download(size.file_id, destination=BytesIO())
    return buf.getvalue()


@router.get("/api/avatar/{user_id}")
async def get_avatar(
    user_id: int,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
):
    from hashlib import sha256

    from fastapi.responses import Response
    from backend.redis_db import async_redis

    viewer_id = user_data["id"]
    if not 0 < user_id < 2**63:
        raise HTTPException(status_code=404)
    if viewer_id != user_id:
        friendship = await session.scalar(select(Friendship.id).where(
            Friendship.status.in_(("pending", "accepted")),
            or_(and_(Friendship.user_id == viewer_id, Friendship.friend_id == user_id),
                and_(Friendship.user_id == user_id, Friendship.friend_id == viewer_id)),
        ).limit(1))
        if friendship is None:
            raise HTTPException(status_code=404)
    db_user = await session.get(User, user_id)
    if not db_user or db_user.banned or not db_user.photo_url:
        raise HTTPException(status_code=404)

    photo_version = sha256(db_user.photo_url.encode()).hexdigest()
    await session.commit()
    cache_key = f"avatar:{user_id}:{photo_version}"
    cached = await async_redis.get(cache_key)
    if cached is None:
        try:
            cached = await _fetch_avatar(user_id) or b""
        except Exception:
            raise HTTPException(status_code=502) from None
        await async_redis.set(cache_key, cached, ex=AVATAR_TTL if cached else AVATAR_MISS_TTL)

    if not cached:
        raise HTTPException(status_code=404)
    return Response(content=cached, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


async def _greet_new_friends(user: User, inviter_id: int):
    from backend.telegram.notify import greet_new_friend
    await greet_new_friend(user, inviter_id)


async def intro_status(session: AsyncSession, user_id: int) -> dict:
    # Момент ответа остаётся в журнале после удаления записи. Уточнения и отказ от
    # разбора туда не попадают. Для остальных действий учитываем текущее состояние.
    first_answer = select(func.min(ContentLog.created_at)).where(
        ContentLog.user_id == user_id, ContentLog.kind == "diary_answer",
    ).scalar_subquery()
    has_report = select(BehavioralReport.id).where(BehavioralReport.user_id == user_id).exists()
    has_full_report = select(BehavioralReport.id).where(
        BehavioralReport.user_id == user_id, BehavioralReport.title != "Мои ценности",
    ).exists()
    planned = DiaryEntry.journey["planned"].as_boolean().is_(True)
    step = DiaryEntry.journey["step"].as_string().is_not(None)
    outcome = DiaryEntry.journey["outcome"].as_string().is_not(None)
    row = (await session.execute(
        select(
            first_answer.label("first_answer_at"),
            (func.count() > 0).label("has_entry"),
            (func.count().filter(step) > 0).label("has_step"),
            (func.count().filter(outcome) > 0).label("has_outcome"),
            has_report.label("has_report"),
            has_full_report.label("has_full_report"),
            (func.count().filter(step, ~outcome, (DiaryEntry.portrait_match_score >= 0) | planned) > 0).label("pending_step"),
        ).select_from(DiaryEntry).where(DiaryEntry.user_id == user_id)
    )).mappings().one()
    first_at = row["first_answer_at"]
    return {**row, "first_answer_at": first_at.isoformat() + "Z" if first_at else None}


# Всё о пользователе для приложения: доступ, баланс и цены, тесты с прогрессом, портрет
@router.get("/api/profile", dependencies=[Depends(after_change)])
async def get_profile(
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    user_id = user_data.get("id")

    photo_url = user_data.get("photo_url")
    db_user = await session.get(User, user_id)
    if db_user:
        opened_at = datetime.utcnow()
        start_param = user_data.get("start_param")
        if not db_user.has_opened_app or (settings.INTRO_FREE_ACCESS and db_user.free_access_until is None):
            await session.refresh(db_user, with_for_update={"key_share": True})
            if not db_user.has_opened_app:
                await capture_referral(session, db_user, start_param, now=opened_at)
                db_user.has_opened_app = True
                db_user.first_opened_at = db_user.first_opened_at or opened_at
            # Две вкладки могут впервые войти одновременно. Проверяем срок под
            # той же блокировкой, что и первое открытие, и никогда не обнуляем его.
            if settings.INTRO_FREE_ACCESS and db_user.free_access_until is None:
                db_user.free_access_until = (db_user.first_opened_at or opened_at) + INTRO_DURATION
        if photo_url and db_user.photo_url != photo_url:
            db_user.photo_url = photo_url

        await record_app_opening(session, user_id, opened_at)
        await session.commit()

        inviter_id = inviter_from_payload(start_param)
        if inviter_id and await befriend(session, user_id, inviter_id, start_param):
            run_in_background(_greet_new_friends(db_user, inviter_id))

    premium = is_premium(db_user)

    # Получаем все категории и тесты
    cats_query = select(Category).options(joinedload(Category.tests))
    categories = (await session.execute(cats_query)).scalars().unique().all()
    categories = sorted(categories, key=lambda c: 0 if c.name.lower() == "темперамент" else (2 if c.name.lower() == "профориентация" else 1))

    # Получаем прогресс пользователя
    prog_query = select(Progress).where(Progress.user_id == user_id).order_by(Progress.created_at, Progress.id)
    latest_progress = {p.test_id: p for p in (await session.execute(prog_query)).scalars()}
    progresses = latest_progress.values()
    tests_with_results = {p.test_id for p in progresses if has_test_result(p.hardcode_value, p.value)}

    # Собираем словарь прогресса: test_id -> результат
    user_results = {}
    matched_results = {}

    # Сначала соберем все test_id, по которым есть валидные value
    valid_progresses = [p for p in progresses if not p.hardcode_value and p.value is not None]
    test_ids = [p.test_id for p in valid_progresses]

    # Загружаем все результаты для этих тестов за один запрос
    test_results_map = {}
    if test_ids:
        res_query = select(Result).where(Result.test_id.in_(test_ids)).order_by(Result.id)
        all_results = (await session.execute(res_query)).scalars().all()
        for r in all_results:
            if r.test_id not in test_results_map:
                test_results_map[r.test_id] = []
            test_results_map[r.test_id].append(r)

    for p in progresses:
        if p.hardcode_value:
            user_results[p.test_id] = p.hardcode_value
        else:
            if p.value is None:
                continue

            # Ищем текстовый результат по баллам в памяти
            results_for_test = test_results_map.get(p.test_id, [])
            matched_name = None
            for r in results_for_test:
                if r.range_from <= p.value and (r.range_to is None or r.range_to >= p.value):
                    matched_name = r.name
                    matched_results[p.test_id] = r
                    break

            user_results[p.test_id] = matched_name if matched_name else f"Балл: {p.value}"

    result_data = []
    total_tests = 0
    passed_tests = 0
    portrait_progress_ids = {}

    for cat in categories:
        cat_data = {
            "id": cat.id,
            "name": cat.name,
            "has_test_result": any(t.id in tests_with_results for t in cat.tests),
            "tests": [],
        }
        for t in cat.tests:
            total_tests += 1
            passed = t.id in tests_with_results
            if passed:
                passed_tests += 1
                portrait_progress_ids[str(t.id)] = latest_progress[t.id].id
            cat_data["tests"].append({
                "id": t.id,
                "name": t.name,
                "passed": passed,
                "result_text": test_wording(user_results.get(t.id)) if passed else None,
                "diary_questions": diary_questions(t.id, matched_results.get(t.id)) if passed else [],
                **(discussion_fields(t.id, matched_results.get(t.id), latest_progress[t.id].id) if passed else {}),
            })
        result_data.append(cat_data)

    portrait_query = select(PersonalityPortrait).where(PersonalityPortrait.user_id == user_id)
    portrait_obj = (await session.execute(portrait_query)).scalars().first()
    portrait_data = None
    if portrait_obj:
        metadata = read_portrait_metadata(portrait_obj.technical_summary)
        portrait_data = {
            "content": portrait_obj.content,
            "tests_count": portrait_obj.tests_count,
            "sections": metadata["sections"] if metadata else None,
            "needs_update": metadata is None or metadata["progress_ids"] != portrait_progress_ids,
            # По смене времени приложение понимает, что новый портрет готов
            "updated_at": portrait_obj.updated_at.isoformat() if portrait_obj.updated_at else None,
        }

    renewal_consent = None
    renewal_not_before = None
    renewal_method_label = None
    if db_user and db_user.yookassa_payment_method_id and db_user.autorenew_consent_payment_id:
        renewal_consent = await session.get(Payment, db_user.autorenew_consent_payment_id)
        if renewal_consent:
            renewal_method_label = renewal_consent.autorenew_method_label
        renewal_not_before = db_user.premium_until
        if renewal_not_before and db_user.autorenew_reminded_for == renewal_not_before and db_user.autorenew_reminded_at:
            renewal_not_before = max(renewal_not_before, db_user.autorenew_reminded_at + timedelta(days=1))
    elif db_user and db_user.yookassa_payment_method_id == "demo-autorenew-screenshot-2026-11-08":
        renewal_method_label = "Мир •••• 4242"

    partner_account = await session.get(PartnerAccount, user_id) if db_user else None
    is_partner = bool(partner_account and partner_account.enabled and not db_user.banned)
    now = datetime.utcnow()
    free = has_free_access(db_user, now)
    payments_enabled = settings.yookassa_configured
    prices = {
        "premium": PREMIUM_PRICE,
        "premium_gifts": [{"days": days, "amount": amount} for days, amount in PREMIUM_GIFT_PRICES.items()],
    }
    if not free:
        prices.update(
            min_topup_leaves=MIN_TOPUP_LEAVES,
            max_topup_leaves=MAX_TOPUP_LEAVES,
            rubles_per_leaf=RUBLES_PER_LEAF,
            **AI_PRICES,
        )
    return {
        "categories": result_data,
        "intro": await intro_status(session, user_id),
        "total_tests": total_tests,
        "passed_tests": passed_tests,
        "portrait": portrait_data,
        "access_level": "Premium" if premium else "Free",
        "access_expires_at": db_user.premium_until.isoformat() + "Z" if premium else None,
        "free_access": free,
        "free_access_until": db_user.free_access_until.isoformat() + "Z" if free else None,
        "free_access_remaining_ms": int((db_user.free_access_until - now).total_seconds() * 1000) if free else 0,
        "payments_enabled": payments_enabled,
        "has_active_subscription": settings.yookassa_configured and bool(db_user and db_user.yookassa_payment_method_id),
        "premium_autorenew": payments_enabled and settings.YOOKASSA_AUTORENEW and user_id > 0,
        "premium_autorenew_terms_version": AUTORENEW_TERMS_VERSION,
        "premium_period_days": PREMIUM_PERIOD_DAYS,
        "autorenew_amount": renewal_consent.amount if renewal_consent else None,
        "autorenew_method_label": renewal_method_label,
        "autorenew_not_before": renewal_not_before.isoformat() + "Z" if renewal_not_before else None,
        "balance": (db_user.balance or 0) if db_user else 0,
        "balance_before_exchange": db_user.balance_before_exchange if db_user else None,
        "prices": prices,
        "diary_reminders": db_user.diary_reminders if db_user else True,
        "is_admin": is_admin(db_user),
        "codex_enabled": bool(codex_username(db_user)),
        "is_partner": is_partner,
        "partner_payouts_enabled": is_partner and partner_account.payouts_enabled,
        "bonuses": await bonus_list(session, user_id) if db_user else [],
        "dictation_unlimited": free or premium,
        "dictation_trial": not (free or premium) and not await dictation_trial_used(session, user_id),
    }


# Статистика для профиля: сколько пользователь с нами и что успел сделать.
# Сегодняшнюю дату присылает клиент, как и для дневника: день зависит от часового пояса
@router.get("/api/profile/stats")
async def get_profile_stats(
    today: str,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session),
    timezone: str | None = None,
):
    user_id = user_data.get("id")
    try:
        today_date = datetime.strptime(today, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="today должен быть в формате YYYY-MM-DD") from None

    db_user = await session.get(User, user_id)
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")

    async def count(query) -> int:
        return (await session.execute(query)).scalar_one()

    entries = await count(select(func.count(DiaryEntry.id)).where(DiaryEntry.user_id == user_id))
    reports = await count(select(func.count(BehavioralReport.id)).where(BehavioralReport.user_id == user_id))
    compatibility = await count(select(func.count(CompatibilityReport.id)).where(CompatibilityReport.user_id == user_id))
    friends = await count(select(func.count(Friendship.id)).where(
        Friendship.status == "accepted",
        or_(Friendship.user_id == user_id, Friendship.friend_id == user_id),
    ))

    joined = (db_user.first_opened_at or db_user.created_at).date()
    return {
        "days_with_us": max((today_date - joined).days + 1, 1),
        "diary_entries": entries,
        **await diary_streaks(session, user_id, today_date, timezone),
        "reports": reports + compatibility,
        "friends": friends,
    }


class SettingsUpdate(BaseModel):
    diary_reminders: bool


@router.patch("/api/settings")
async def update_settings(
    payload: SettingsUpdate,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    db_user = await session.get(User, user_data.get("id"))
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")
    db_user.diary_reminders = payload.diary_reminders
    await session.commit()
    return {"status": "success"}


class BonusesSeen(BaseModel):
    kinds: list[str]


# Приложение показало, что бонусы начислены: в следующий раз не повторять
@router.post("/api/bonuses/seen")
async def bonuses_seen(
    payload: BonusesSeen,
    user_data: dict = Depends(validate_twa_data),
    session: AsyncSession = Depends(get_session)
):
    await mark_seen(session, user_data.get("id"), payload.kinds)
    return {"status": "success"}


# Запуск с главного экрана видит только браузер, поэтому о нем сообщает само приложение
@router.post("/api/bonuses/install")
async def app_installed(user_data: dict = Depends(validate_twa_data)):
    return {"amount": await award(user_data.get("id"), "install_app")}


@router.post("/api/bonuses/light-theme")
async def light_theme_enabled(user_data: dict = Depends(validate_twa_data)):
    return {"amount": await award(user_data.get("id"), "light_theme")}
