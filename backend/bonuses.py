"""Разовые бонусы за первые шаги, тесты и серии записей. Суммы задаются в backend/pricing.py."""
from collections.abc import Iterable

from loguru import logger
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from backend.database import async_session
from backend.database.models import Bonus, Question, Test, User
from backend.pricing import ANSWERS_PER_LEAF, BONUSES, FIRST_TEST_BONUS, STREAK_DAYS
from backend.progress import completed_tests
from backend.token_usage import credit_tokens

# Раньше каждый вид отчёта был отдельным шагом. Сохраняем историю и учитываем
# даже отметки с нулевой суммой за шаги, выполненные до запуска бонусов.
LEGACY_REPORT_KINDS = (
    "report_repeating_events", "report_effective_reactions", "report_energy", "report_competence",
)

# Задание на странице бонусов и за что начислено — в сообщении о бонусе.
# Порядок — путь по приложению: в нем бонусы и показываются
BONUS_TEXTS = {
    "portrait": ("Сформировать портрет личности", "за портрет личности"),
    "diary_answer": ("Получить ответ дневника на запись", "за первый ответ дневника"),
    "report": ("Сформировать любой отчёт", "за первый отчёт"),
    "friend_invited": ("Пригласить друга по своей ссылке", "за друга по твоей ссылке"),
    "compatibility": ("Узнать совместимость с другом", "за первый анализ совместимости"),
    "install_app": ("Установить приложение на главный экран", "за приложение на главном экране"),
    "light_theme": ("Попробовать светлую тему", "за светлую тему"),
    **{kind: (f"Собрать серию из {days} дней", f"за серию из {days} дней в дневнике")
       for kind, days in STREAK_DAYS.items()},
}


async def _credit_bonus(
    session: AsyncSession, user_id: int, kind: str, amount: int, *, seen: bool = False, remainder: int | None = None,
) -> int:
    if kind == "report":
        previous = select(Bonus.id).where(Bonus.user_id == user_id, Bonus.kind.in_(LEGACY_REPORT_KINDS))
        if await session.scalar(select(previous.exists())):
            return 0
    inserted_id = await session.scalar(
        insert(Bonus).values(user_id=user_id, kind=kind, amount=amount, seen=seen)
        .on_conflict_do_nothing(constraint="uq_bonuses_user_kind")
        .returning(Bonus.id)
    )
    if inserted_id is None:
        return 0
    # Даже короткий тест с нулевой выплатой переносит ответы и помечается пройденным.
    changes = {"balance": User.balance + amount}
    if remainder is not None:
        changes["test_answer_remainder"] = remainder
    await session.execute(update(User).where(User.id == user_id).values(**changes))
    if amount:
        credit_tokens(session, user_id, amount, "bonus")
    return amount


async def award(user_id: int, kind: str, *, session: AsyncSession | None = None) -> int:
    """Начисляет бонус, если его еще не было. Возвращает начисленные токены, 0 — если бонус уже получен.
    Сбой не мешает самому действию: бонус только пропадает, поэтому ошибки здесь не выходят наружу"""
    amount = BONUSES[kind]
    try:
        if session is not None:
            async with session.begin_nested():
                return await _credit_bonus(session, user_id, kind, amount)
        async with async_session() as db:
            credited = await _credit_bonus(db, user_id, kind, amount)
            await db.commit()
    except Exception:
        logger.exception(f"Bonus {kind} for {user_id} failed")
        return 0
    return credited


async def test_history(session: AsyncSession, user_id: int, earned: Iterable[str] | None = None) -> set[str]:
    # После сброса остаётся журнал, а после удаления теста из каталога — его бонус.
    # До введения бонусов по тестам первый тест отмечали отдельным ключом first_test.
    if earned is None:
        earned = await session.scalars(select(Bonus.kind).where(Bonus.user_id == user_id))
    history = {kind for kind in earned if kind == "first_test" or kind.startswith("test:")}
    history.update(f"test:{test_id}" for test_id in await session.scalars(completed_tests(user_id)))
    return history


def _test_bonus(question_count: int, *, first_test: bool, carried: int) -> dict | None:
    if question_count <= 0:
        return None
    return {
        "amount": FIRST_TEST_BONUS if first_test else (question_count + carried) // ANSWERS_PER_LEAF,
        "first_test": first_test,
        "answers_per_leaf": ANSWERS_PER_LEAF,
        "carried_answers": carried,
    }


async def _carried_answers(session: AsyncSession, user_id: int) -> int:
    # Читаем актуальное значение после блокировки, даже если бот уже загрузил User.
    return await session.scalar(select(User.test_answer_remainder).where(User.id == user_id)) or 0


async def available_test_bonus(
    session: AsyncSession, user_id: int, test_id: int, question_count: int, *, history: set[str] | None = None,
) -> dict | None:
    if history is None:
        history = await test_history(session, user_id)
    if f"test:{test_id}" in history:
        return None
    carried = await _carried_answers(session, user_id) if history else 0
    return _test_bonus(question_count, first_test=not history, carried=carried)


async def award_test_bonus(
    session: AsyncSession, user_id: int, test_id: int, question_count: int, *, history: set[str] | None = None,
) -> int:
    """Начисляет бонус под блокировкой пользователя перед сохранением результата."""
    bonus = await available_test_bonus(session, user_id, test_id, question_count, history=history)
    if bonus is None:
        return 0
    remainder = 0 if bonus["first_test"] else (bonus["carried_answers"] + question_count) % ANSWERS_PER_LEAF
    return await _credit_bonus(session, user_id, f"test:{test_id}", bonus["amount"], seen=True, remainder=remainder)


async def bonus_list(session: AsyncSession, user_id: int) -> list[dict]:
    """Список бонусов для профиля и уведомлений приложения."""
    rows = await session.scalars(select(Bonus).where(Bonus.user_id == user_id))
    got = {b.kind: b for b in rows}
    old_reports = [got[kind] for kind in LEGACY_REPORT_KINDS if kind in got]
    if old_reports and "report" not in got:
        # Показываем первое реальное начисление, если оно было.
        got["report"] = min(old_reports, key=lambda b: (b.amount == 0, b.id))
    history = await test_history(session, user_id, got)
    carried = await _carried_answers(session, user_id) if history else 0
    tests = await session.execute(
        select(Test.id, Test.name, func.count(Question.id))
        .outerjoin(Question)
        .group_by(Test.id)
        .order_by(Test.category_id, Test.order_number, Test.id)
    )
    test_bonuses = []
    for test_id, name, question_count in tests:
        kind = f"test:{test_id}"
        earned = got.get(kind)
        done = kind in history
        if done:
            reward = {"amount": earned.amount if earned is not None else 0}
        else:
            reward = _test_bonus(question_count, first_test=not history, carried=carried)
            if reward is None:
                continue
            # Варианты следующего теста. Для общей суммы остаток учитывается один раз.
            reward["question_count"] = question_count
        test_bonuses.append({
            "kind": kind,
            "test_id": test_id,
            "title": f"Пройти тест «{name}»",
            "reason": f"за первое прохождение теста «{name}»",
            "done": done,
            "new": earned is not None and not earned.seen,
            **reward,
        })
    return test_bonuses + [{
        "kind": kind,
        "title": title,
        "reason": reason,
        "amount": got[kind].amount if kind in got else BONUSES[kind],
        "done": kind in got,
        "new": kind in got and not got[kind].seen,
        **({"streak_days": STREAK_DAYS[kind]} if kind in STREAK_DAYS else {}),
    } for kind, (title, reason) in BONUS_TEXTS.items()]


async def mark_seen(session: AsyncSession, user_id: int, kinds: list[str]):
    if "report" in kinds:
        kinds = [*kinds, *LEGACY_REPORT_KINDS]
    await session.execute(
        update(Bonus).where(Bonus.user_id == user_id, Bonus.kind.in_(kinds)).values(seen=True)
    )
    await session.commit()
