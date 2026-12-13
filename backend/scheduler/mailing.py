import asyncio
from datetime import datetime

from apscheduler.triggers.interval import IntervalTrigger
from loguru import logger
from sqlalchemy import select

from backend.database import async_session
from backend.database.models import Mailing, User
from backend.scheduler import scheduler
from backend.telegram.bot import bot

BATCH_SIZE = 50


@scheduler.scheduled_job(IntervalTrigger(minutes=1), max_instances=1, coalesce=True)
async def mailings():
    async with async_session() as session:
        due = (await session.scalars(
            select(Mailing.id).where(
                Mailing.was_notified.is_(False), Mailing.was_stopped.is_not(True),
                Mailing.was_deleted.is_not(True), Mailing.scheduled_at <= datetime.now(),
            ).order_by(Mailing.scheduled_at, Mailing.id)
        )).all()
        for mailing_id in due:
            await deliver_mailing(session, mailing_id)


async def deliver_mailing(session, mailing_id):
    users = (await session.scalars(
        select(User.id).where(User.id > 0, User.banned.is_not(True)).order_by(User.id)
    )).all()
    for start in range(0, len(users), BATCH_SIZE):
        mailing = await session.get(Mailing, mailing_id, populate_existing=True, with_for_update=True)
        if not mailing or mailing.was_notified or mailing.was_stopped or mailing.was_deleted:
            await session.commit()
            return

        # Preserve the old [message IDs, user ID] format. Reserve before contacting Telegram:
        # null means delivery is uncertain after interruption, [] means a failed recipient.
        receipts = {user_id: messages for messages, user_id in mailing.sent or []}
        batch = [uid for uid in users[start:start + BATCH_SIZE] if uid not in receipts]
        if not batch:
            continue
        receipts.update(dict.fromkeys(batch))
        mailing.sent = [[messages, uid] for uid, messages in receipts.items()]
        await session.commit()

        results = await asyncio.gather(*(send(mailing, uid) for uid in batch), return_exceptions=True)
        for uid, result in zip(batch, results, strict=True):
            receipts[uid] = [] if isinstance(result, BaseException) else result
        mailing.sent = [[messages, uid] for uid, messages in receipts.items()]
        await session.commit()

    mailing = await session.get(Mailing, mailing_id, populate_existing=True, with_for_update=True)
    if not mailing or mailing.was_notified or mailing.was_stopped or mailing.was_deleted:
        await session.commit()
        return
    mailing.completed_at = datetime.now()
    mailing.was_notified = True
    await session.commit()
    if mailing.user_id:
        sent = sum(bool(messages) for messages, _ in mailing.sent or [])
        try:
            await bot.send_message(
                chat_id=mailing.user_id,
                text=f"<b>Рассылка завершена</b>\nПодтверждено доставок {sent} из {len(mailing.sent or [])}.",
            )
        except Exception as error:
            logger.warning("Mailing status notification failed: {}", type(error).__name__)


async def send(mailing: Mailing, user_id: int):
    results = await asyncio.gather(*(
        bot.copy_message(chat_id=user_id, from_chat_id=mailing.chat_id, message_id=message_id)
        for message_id in mailing.message_ids
    ), return_exceptions=True)
    messages = [message.message_id for message in results if not isinstance(message, BaseException)]
    if len(messages) == len(results):
        return messages
    # Roll back a partial multi-message delivery, without interrupting other recipients.
    await asyncio.gather(*(
        bot.delete_message(chat_id=user_id, message_id=message_id) for message_id in messages
    ), return_exceptions=True)
    return []
