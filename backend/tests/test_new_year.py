import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from redis.exceptions import RedisError


class NewYearPreviewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with patch.dict(os.environ, {
            "BOT_TOKEN": "12345:test", "BOT_LINK": "https://t.me/example", "WEB_APP_URL": "https://localhost/",
            "REQUESTS_CHAT_ID": "1", "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test", "POSTGRES_HOST": "localhost",
            "POSTGRES_PORT": "5432", "POSTGRES_USER": "test", "POSTGRES_PASSWORD": "test",
        }):
            from backend.api.routers import new_year
            from backend.telegram.bot import bot
        cls.feature = new_year
        cls.bot = bot
        cls.path = "/api/new-year/preview"

    def setUp(self):
        app = FastAPI()
        app.include_router(self.feature.router)
        self.user_id = 101
        app.dependency_overrides[self.feature.validate_twa_data] = lambda: {"id": self.user_id}
        self.client = TestClient(app)
        self.data = {}
        self.redis = AsyncMock()
        self.redis.get.side_effect = self.data.get

        def save(key, val, ex, nx=False):
            if nx and key in self.data:
                return False
            self.assertGreater(ex, 0)
            self.data[key] = val.encode()
            return True

        self.redis.set.side_effect = save
        self.enterContext(patch.object(self.feature, "async_redis", self.redis))

    def test_self_only_and_no_counter(self):
        self.assertEqual(self.client.put(self.path, json={"toy": "rabbit"}).json(), {"toy": "rabbit"})
        self.client.put(self.path, json={"toy": "orange"})
        self.assertEqual(len(self.data), 1)
        original = self.client.get(self.path)
        self.assertIn("no-store", original.headers["cache-control"])
        self.assertEqual(set(original.json()), {"toy", "link", "invitation"})
        self.assertEqual(original.json()["toy"], "orange")
        self.user_id = 202
        self.assertEqual(self.client.get(self.path + "?user_id=101").json(), {**original.json(), "toy": None})
        self.assertEqual(self.client.put(self.path, json={"toy": "mitten", "user_id": 101}).status_code, 422)
        self.assertEqual(self.client.put(self.path, json={"toy": "gift"}).status_code, 422)
        self.client.put(self.path, json={"toy": "mitten"})
        self.user_id = 101
        self.assertEqual(self.client.get(self.path).json(), original.json())
        self.user_id = -1
        self.assertEqual(self.client.get(self.path).status_code, 403)

    def test_telegram_invitation_uses_generic_photo_and_private_picker(self):
        self.data[self.feature.PHOTO_KEY] = b"generic-photo"
        with patch.object(self.bot, "save_prepared_inline_message", AsyncMock(return_value=SimpleNamespace(id="card"))) as prepare, \
                patch.object(self.bot, "send_photo", AsyncMock()) as send:
            self.assertEqual(self.client.post(self.path + "/invitation").json(), {"prepared_id": "card"})
            self.assertEqual(self.client.post(self.path + "/invitation").json(), {"prepared_id": None})
            send.assert_not_awaited()
            prepare.assert_awaited_once()
            args = prepare.await_args.kwargs
            self.assertEqual(args["user_id"], 101)
            self.assertTrue(args["allow_user_chats"])
            self.assertFalse(args["allow_group_chats"] or args["allow_channel_chats"] or args["allow_bot_chats"])
            card = args["result"]
            self.assertEqual(card.photo_file_id, "generic-photo")
            link = card.reply_markup.inline_keyboard[0][0].url
            self.assertEqual(link, self.client.get(self.path).json()["link"])
            self.assertTrue(link.endswith("?startapp=tree2027_preview"))
            self.assertIn(link, card.caption)
            self.assertIn("Предпросмотр", card.caption)

    def test_no_false_success_and_fallback_for_share(self):
        self.redis.set.side_effect = RedisError()
        self.assertEqual(self.client.put(self.path, json={"toy": "cookie"}).status_code, 503)
        self.redis.get.side_effect = RedisError()
        self.assertEqual(self.client.get(self.path).status_code, 503)
        self.assertEqual(self.client.post(self.path + "/invitation").json(), {"prepared_id": None})

    def test_preview_card_delivered_once_to_selected_chat(self):
        import asyncio
        from backend.telegram import new_year as messages

        sender = AsyncMock()
        sender.send_photo.return_value = SimpleNamespace(photo=[SimpleNamespace(file_id="photo-id")])
        with patch.object(messages, "async_redis", self.redis):
            asyncio.run(messages.send_preview(sender, 101))
        sender.send_photo.assert_awaited_once()
        sent = sender.send_photo.await_args.kwargs
        self.assertEqual(sent["chat_id"], 101)
        self.assertIn("Предпросмотр", sent["caption"])
        button = sent["reply_markup"].inline_keyboard[0][0]
        self.assertEqual(button.web_app.url, messages.settings.telegram_web_app_url.rstrip("/") + "/?page=tree2027_preview")
        self.assertEqual(self.data, {messages.PHOTO_KEY: b"photo-id"})

    def test_announcement(self):
        import asyncio
        from backend.telegram import new_year as messages

        sender = AsyncMock()
        asyncio.run(messages.send_announcement(sender, 101, "photo-id"))
        sent = sender.send_photo.await_args.kwargs
        self.assertIn("7 января", sent["caption"])
        self.assertNotIn("Предпросмотр", sent["caption"])
        self.assertTrue(sent["reply_markup"].inline_keyboard[0][0].web_app.url.endswith("?page=tree2027"))
        self.assertTrue(messages.friend_link(live=True).endswith("?startapp=tree2027"))
        self.assertNotIn("Предпросмотр", messages.friend_card("photo-id", live=True).caption)

    def test_draw_has_one_stable_result(self):
        import asyncio
        from datetime import timedelta
        from unittest.mock import Mock
        from backend import new_year as raffle

        self.assertEqual(raffle.phase(raffle.START - timedelta(seconds=1)), "early")
        self.assertEqual(raffle.phase(raffle.START), "open")
        self.assertEqual(raffle.phase(raffle.DRAW), "closed")
        session = AsyncMock()
        session.add = Mock()
        session.get.side_effect = [None, SimpleNamespace(winner_id=202)]
        session.scalars.return_value = SimpleNamespace(all=lambda: [101, 202])
        with patch.object(raffle, "datetime") as clock, patch.object(raffle.secrets, "choice", return_value=202) as choice:
            clock.now.return_value = raffle.START
            self.assertIsNone(asyncio.run(raffle.draw(session)))
            clock.now.return_value = raffle.DRAW
            self.assertEqual(asyncio.run(raffle.draw(session)).winner_id, 202)
            self.assertEqual(asyncio.run(raffle.draw(session)).winner_id, 202)
            self.assertFalse(asyncio.run(raffle.enter(session, 101, "cookie")))
            choice.assert_called_once_with([101, 202])
            session.add.assert_called_once()
