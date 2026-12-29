"""Вымышленная история для нового гостя. Все записи принадлежат только его профилю."""

from datetime import date, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from backend.database.models import BehavioralReport, ContentLog, DiaryEntry, Progress, ProgressLog, User
from backend.database.patterns.result import result_for_points

GUEST_EVENTS = (
    "Обещала коллеге посмотреть пару слайдов. Через час всё ещё правила презентацию, "
    "а на рисование уже не успевала. Злилась на себя.",
    "Коллега снова попросил помочь. Сказала, что у меня есть пятнадцать минут. "
    "Мы успели выбрать обложку, а я потом спокойно дошла до студии.",
)
GUEST_INSIGHT = (
    "Ты дважды помогла коллеге. В первый раз правки заняли час, и ты пропустила рисование. "
    "Во второй раз ты сразу выделила пятнадцать минут и успела и помочь, и попасть в студию."
)


def _entry(user_id, day, at, *, question, event, score, mirror, idea, clarify, step, check, accepted=False, outcome=None):
    journey = {"dialogue": question}
    if accepted or outcome:
        journey.update(reviewed=True, step=step, check=check)
    if outcome:
        journey["outcome"] = outcome
    reply = (
        f"## Зеркало\n\n{mirror}\n\n"
        f"## Мои предположения\n\n{idea}\n\n"
        f"## Что можно дополнить\n\n{clarify}\n\n"
        f"## Могу предложить попробовать\n\n**{step}**\n\n"
        f"## Что проверить после\n\n*{check}*"
    )
    return DiaryEntry(
        user_id=user_id, date=day, created_at=at, updated_at=at,
        event=event, reaction="", journey=journey,
        portrait_match_score=score, portrait_match_explanation=reply,
    )


async def seed_guest(session: AsyncSession, user_id: int, today: date) -> User:
    """Наполняем профиль в транзакции выдачи гостевого доступа."""
    now = datetime.utcnow()
    user = User(
        id=user_id, tg_first_name="Саша", balance=300, premium_until=now + timedelta(days=1),
        diary_reminders=False, admin=False, first_opened_at=now - timedelta(days=4),
    )
    session.add(user)
    await session.flush()

    # Помощь другим и свои планы, темп и переключение. Интерпретации берём
    # из действующего каталога стенда, как при обычном прохождении теста.
    for test_id, points in ((21, 308), (27, 707)):
        result = await session.scalar(result_for_points(test_id, points))
        if result and result.name:
            at = now - timedelta(days=4)
            session.add_all([
                Progress(user_id=user_id, test_id=test_id, value=points, created_at=at, updated_at=at),
                ProgressLog(user_id=user_id, test_id=test_id, created_at=at),
            ])

    entries = [
        _entry(
            user_id, today - timedelta(days=3), now - timedelta(days=3),
            question="Что сегодня отняло больше всего сил?",
            event=GUEST_EVENTS[0],
            score=82,
            mirror="Ты согласилась посмотреть два слайда и в итоге отдала этому целый час. А вечером тебе хотелось порисовать.",
            idea="Возможно, тебя задело, что решение отменить свои планы как будто принялось само.",
            clarify="В какой момент двух слайдов стало мало?",
            step="Перед следующей просьбой загляни в календарь и назови время, которое можешь выделить.",
            check="Что изменилось, когда ты заранее назвала время?",
            outcome="Стало легче",
        ),
        _entry(
            user_id, today - timedelta(days=2), now - timedelta(days=2),
            question="Какой момент дня хочется запомнить?",
            event="В обед вышла со скетчбуком. Пока рисовала вывеску булочной, чай остыл. Впервые за неделю я даже не вспомнила про телефон.",
            score=74,
            mirror="Тебя так увлекла вывеска, что ты заметила время только по остывшему чаю.",
            idea="Похоже, для любимого дела тебе хватило даже короткого обеда.",
            clarify="Что первым привлекло твой взгляд на этой вывеске?",
            step="Оставь скетчбук в сумке и найди по дороге одну деталь для нового рисунка.",
            check="Получилось заметить что-то интересное по пути?",
        ),
        _entry(
            user_id, today - timedelta(days=1), now - timedelta(days=1),
            question="Как тебе удалось сохранить время для себя?",
            event=GUEST_EVENTS[1],
            score=58,
            mirror="Ты обозначила, сколько у тебя есть времени. За эту четверть часа вы вместе выбрали обложку.",
            idea="Возможно, конкретное время помогло вам сразу выбрать главное.",
            clarify="Как коллега отреагировал на твой ответ?",
            step="Запиши фразу, которой тебе было удобно обозначить границу.",
            check="Хочется ли воспользоваться этой фразой ещё раз?",
            accepted=True,
        ),
        _entry(
            user_id, today, now,
            question="Что сегодня прибавило тебе сил?",
            event="Показала подруге рисунок булочной. Она узнала это место по одной букве! Теперь хочется нарисовать всю нашу улицу.",
            score=79,
            mirror="Подруга узнала булочную по одной букве, а у тебя уже появилась идея целой серии.",
            idea="Похоже, особенно приятно, когда кто-то замечает ту же деталь, что и ты.",
            clarify="Какое место на улице хочется показать подруге следующим?",
            step="Выбери одно окно или витрину и сделай набросок за пять минут.",
            check="Что тебе больше понравилось в этот раз — искать сюжет или рисовать?",
        ),
    ]
    for entry in entries:
        session.add_all([
            entry,
            ContentLog(user_id=user_id, kind="diary_entry", created_at=entry.created_at),
            ContentLog(user_id=user_id, kind="diary_answer", created_at=entry.created_at),
        ])

    session.add_all([
        BehavioralReport(
            user_id=user_id, title="Энергия", period_start=entries[0].date, period_end=today,
            created_at=now, is_read=True,
            content=(
                "## Источники энергии\n\n"
                "В обед ты настолько увлеклась рисунком вывески, что забыла про телефон. "
                "Когда подруга узнала булочную по одной букве, захотелось нарисовать целую улицу. "
                "**Внимание к деталям и возможность поделиться находкой** дали тебе силы на новый замысел.\n\n"
                "## Пожиратели энергии\n\n"
                "Дважды коллега просил тебя о помощи. В первый раз работа заняла час, "
                "и ты пропустила рисование. Во второй раз ты сразу выделила пятнадцать минут. "
                "Вы успели выбрать обложку, а ты успела в студию.\n\n"
                "## Краткий вывод\n\n"
                "В этих двух историях многое зависело от того, **могла ли ты сама решить, когда закончить**. "
                "Когда это удалось, в одном дне нашлось место и для коллеги, и для рисунков."
            ),
        ),
        ContentLog(user_id=user_id, kind="energy", created_at=now),
    ])
    return user
