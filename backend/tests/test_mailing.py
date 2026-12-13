import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

for key, value in {
    "BOT_TOKEN": "12345:test", "WEB_APP_URL": "http://localhost", "BOT_LINK": "https://t.me/example",
    "REQUESTS_CHAT_ID": "1", "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test", "POSTGRES_HOST": "localhost",
    "POSTGRES_PORT": "5432", "POSTGRES_USER": "test", "POSTGRES_PASSWORD": "test",
}.items():
    os.environ.setdefault(key, value)

from backend.scheduler import mailing


class MailingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.item = SimpleNamespace(
            sent=[], was_notified=False, was_stopped=False, was_deleted=False, user_id=123,
        )
        self.session = AsyncMock()
        self.session.get.return_value = self.item
        self.session.scalars.return_value = SimpleNamespace(all=lambda: list(range(1, 68)))

    async def test_preserves_every_batch_and_isolates_failed_recipient(self):
        async def send(item, user_id):
            if user_id == 7:
                raise TimeoutError
            return [user_id + 100]

        with patch.object(mailing, "send", side_effect=send) as delivery, patch.object(
            mailing.bot, "send_message", new_callable=AsyncMock
        ) as notify:
            await mailing.deliver_mailing(self.session, 1)
            await mailing.deliver_mailing(self.session, 1)
        self.assertEqual(delivery.await_count, 67)
        self.assertEqual(len(self.item.sent), 67)
        self.assertEqual(self.item.sent[6], [[], 7])
        self.assertEqual(self.item.sent[-1], [[167], 67])
        self.assertTrue(self.item.was_notified)
        notify.assert_awaited_once()

    async def test_restart_skips_unconfirmed_and_completed_recipients(self):
        self.item.sent = [[None, 1], [[102], 2]]
        with patch.object(mailing, "send", return_value=[123]) as delivery, patch.object(
            mailing.bot, "send_message", new_callable=AsyncMock
        ):
            await mailing.deliver_mailing(self.session, 1)
        self.assertEqual(delivery.await_count, 65)
        self.assertEqual(self.item.sent[:2], [[None, 1], [[102], 2]])
