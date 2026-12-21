import asyncio
import random
from datetime import datetime, timedelta

from apscheduler.triggers.cron import CronTrigger
from loguru import logger
from sqlalchemy import select

from backend.database import async_session
from backend.database.models import DiaryEntry, User
from backend.scheduler import scheduler
from backend.telegram.notify import notify

# Москва без перехода на летнее время — UTC+3
MOSCOW_OFFSET = timedelta(hours=3)

# Текст и кнопка напоминания: каждому пользователю случайный из списка
TEMPLATES = [
    (
        "<b>Как прошёл день?</b>\n\n"
        "<blockquote><b>Событие</b> — что произошло?\n"
        "<b>Реакция</b> — какие чувства возникли и что захотелось сделать?</blockquote>\n\n"
        "<i>Чем чаще ведёшь дневник, тем точнее отчёты.</i>",
        "Открыть дневник",
    ),
    (
        "<b>Что сегодня задело?</b>\n\n"
        "<blockquote>Что обрадовало, разозлило или удивило?</blockquote>\n\n"
        "<i>Вечером реакция помнится лучше, чем через неделю.</i>",
        "Записать",
    ),
    (
        "<b>Пара минут для себя</b>\n\n"
        "<blockquote>Достаточно <b>одного события</b> и твоей реакции на него.</blockquote>\n\n"
        "<i>Даже короткая запись помогает заметить свои реакции.</i>",
        "Сделать запись",
    ),
    (
        "<b>Какой была твоя реакция?</b>\n\n"
        "Вспомни момент, когда что-то пошло не по плану. Что хотелось сделать в ту минуту?\n\n"
        "<i>Запиши одно событие за сегодня.</i>",
        "Открыть дневник",
    ),
    (
        "<b>Остановись на минуту</b>\n\n"
        "<blockquote>Что сегодня было важным? Какие чувства это вызвало и что захотелось сделать?</blockquote>\n\n"
        "<i>Замечать свои реакции — первый шаг к тому, чтобы понимать себя.</i>",
        "Записать день",
    ),
    (
        "<b>Сегодня реакция удивила?</b>\n\n"
        "Может, получилось отреагировать спокойнее, чем обычно. А может, эмоции взяли верх. "
        "Запиши, пока помнишь.\n\n"
        "<i>Такие моменты лучше всего показывают характер.</i>",
        "Записать",
    ),
    (
        "<b>Что запомнилось сегодня?</b>\n\n"
        "Попробуй описать один момент в двух предложениях. Что произошло и как это на тебя повлияло?\n\n"
        "<i>Чем больше записей, тем точнее отчёты отражают твой опыт.</i>",
        "Открыть дневник",
    ),
    (
        "<b>Что сегодня порадовало?</b>\n\n"
        "Вспомни одну приятную мелочь. Как она повлияла на твоё настроение?\n\n"
        "<i>Регулярность важнее длины.</i>",
        "Сделать запись",
    ),
    (
        "<b>Как ты сегодня?</b>\n\n"
        "<blockquote><b>Что случилось?</b>\nКакой была твоя реакция?</blockquote>\n\n"
        "<i>Даже обычный день что-то говорит о тебе.</i>",
        "Записать день",
    ),
    (
        "<b>День подходит к концу</b>\n\n"
        "<blockquote>Вспомни один момент — разговор, новость, мелочь — и свою реакцию на него.</blockquote>\n\n"
        "<i>По таким записям легче заметить, что повторяется.</i>",
        "Открыть дневник",
    ),
]


@scheduler.scheduled_job(CronTrigger(hour=20, minute=0, timezone="Europe/Moscow"))
async def diary_reminders():
    today = (datetime.utcnow() + MOSCOW_OFFSET).date()
    async with async_session() as session:
        wrote_today = select(DiaryEntry.user_id).where(DiaryEntry.date == today)
        user_ids = (await session.execute(
            select(User.id).where(
                User.id > 0,
                User.has_started_bot.is_(True),
                User.id.not_in(wrote_today),
                User.diary_reminders.is_(True),
                User.banned.is_not(True),
            )
        )).scalars().all()

    sent = 0
    for user_id in user_ids:
        text, button = random.choice(TEMPLATES)
        if await notify(user_id, text, query="tab=diary", button=button):
            sent += 1
        # Лимит Telegram — около 30 сообщений в секунду
        await asyncio.sleep(0.05)
    logger.info("Diary reminders for {}: Telegram accepted {} of {}", today, sent, len(user_ids))
