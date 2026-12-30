import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from aiogram.exceptions import TelegramForbiddenError
from aiogram.types import PreparedInlineMessage
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.api.limits import RequestLimits
from backend.api.routers import gifts
from backend.database.models import Payment, PremiumGift, User
from backend.telegram.bot import bot
from settings import settings


class TelegramGiftTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        for table in (User, Payment, PremiumGift):
            table.__table__.create(engine)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        self.order = Payment(id=41, user_id=123, premium_period_days=90, success=True, is_premium_gift=True)
        self.gift = PremiumGift(id=42, payment_id=41, code="a" * 32)
        self.db.add_all([self.order, self.gift])
        self.db.commit()
        self.owner = 123
        self.enterContext(patch.object(settings, "BOT_LINK", "https://t.me/example/"))
        self.throttle = self.enterContext(patch.object(gifts.async_redis, "set", AsyncMock(return_value=True)))
        self.copy = self.enterContext(patch.object(bot, "send_photo", AsyncMock(
            return_value=SimpleNamespace(photo=[SimpleNamespace(file_id="telegram-picture")]))))
        self.prepare = self.enterContext(patch.object(bot, "save_prepared_inline_message", AsyncMock(
            return_value=PreparedInlineMessage(id="picker", expiration_date=1800000000))))
        app = FastAPI()
        app.add_middleware(RequestLimits)
        app.include_router(gifts.router)
        app.dependency_overrides[gifts.validate_twa_data] = lambda: {"id": self.owner}
        app.dependency_overrides[gifts.get_session] = lambda: self
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="https://test")
        self.addAsyncCleanup(self.client.aclose)

    async def execute(self, query):
        return self.db.execute(query)

    async def commit(self):
        self.db.commit()

    async def send(self, body=b"\xff\xd8\xffimage\xff\xd9", prepare=True):
        return await self.client.post(f"/api/gifts/42/telegram?prepare={prepare}", content=body,
                                      headers={"Content-Type": "image/jpeg"})

    async def test_private_photo_caption_and_button_use_the_paid_gift_link(self):
        history = (await self.client.get("/api/gifts")).json()["gifts"][0]
        result = await self.send()
        self.assertEqual(result.json(), {"prepared_id": "picker", "expires": 1800000000})
        copy = self.copy.await_args.kwargs
        self.assertEqual(copy["chat_id"], self.owner)
        self.assertIn("90 дней", copy["caption"])
        link = copy["reply_markup"].inline_keyboard[0][0].url
        self.assertEqual(link, (await self.client.get(history["link"])).headers["location"])
        self.assertTrue(link.startswith("https://t.me/example?start=gift_"))
        self.assertEqual(copy["parse_mode"], "HTML")
        self.assertIn(f'<a href="{link}">Открыть подарок</a>', copy["caption"])
        self.assertNotIn(self.gift.code, copy["caption"])
        args = self.prepare.await_args.kwargs
        self.assertEqual(args["user_id"], self.owner)
        self.assertTrue(args["allow_user_chats"])
        for flag in ("allow_bot_chats", "allow_channel_chats", "allow_group_chats"):
            self.assertFalse(args[flag])
        self.assertEqual(args["result"].photo_file_id, "telegram-picture")
        self.assertEqual(args["result"].caption, copy["caption"])
        self.assertEqual(args["result"].reply_markup, copy["reply_markup"])
        self.assertNotIn(history["link"], result.text)
        self.assertIsNone(self.gift.claimed_by)

    async def test_only_owners_of_paid_unclaimed_gifts_can_send(self):
        self.owner = 987
        self.assertEqual((await self.send()).status_code, 404)
        self.owner = -1
        self.assertEqual((await self.send()).status_code, 404)
        self.owner = 123
        self.order.success = False
        self.assertEqual((await self.send()).status_code, 404)
        self.order.success = True
        self.order.is_premium_gift = False
        self.assertEqual((await self.send()).status_code, 404)
        self.order.is_premium_gift = True
        self.gift.claimed_by = 987
        self.assertEqual((await self.send()).status_code, 409)
        self.copy.assert_not_awaited()

    async def test_copy_can_be_forwarded_when_picker_is_unavailable(self):
        self.assertEqual((await self.send(prepare=False)).json(), {"prepared_id": None, "bot_link": "https://t.me/example"})
        self.prepare.assert_not_awaited()
        self.prepare.side_effect = TimeoutError()
        self.assertEqual((await self.send()).json(), {"prepared_id": None, "bot_link": "https://t.me/example"})
        self.assertEqual(self.copy.await_count, 2)

    async def test_invalid_images_rate_limit_and_bot_access(self):
        self.assertEqual((await self.send(b"not an image")).status_code, 422)
        self.assertEqual((await self.send(b"x" * 524289)).status_code, 413)
        self.throttle.return_value = None
        self.assertEqual((await self.send()).status_code, 429)
        self.copy.assert_not_awaited()
        self.throttle.return_value = True
        self.copy.side_effect = TelegramForbiddenError(method=None, message="Blocked")
        self.assertEqual((await self.send()).status_code, 403)
        self.prepare.assert_not_awaited()

    async def test_native_download_is_temporary_and_never_sends_or_claims(self):
        image = b"\xff\xd8\xffimage\xff\xd9"

        async def save(body=image):
            return await self.client.post("/api/gifts/42/download", content=body, headers={"Content-Type": "image/jpeg"})

        self.owner = 987
        self.assertEqual((await save()).status_code, 404)
        self.owner = 123
        self.order.success = False
        self.assertEqual((await save()).status_code, 404)
        self.order.success = True
        self.assertEqual((await save(b"bad")).status_code, 422)
        self.assertEqual((await save(b"x" * 524289)).status_code, 413)
        self.throttle.assert_not_awaited()
        self.throttle.return_value = None
        self.assertEqual((await save()).status_code, 429)
        self.throttle.return_value = True
        with patch.object(settings, "TELEGRAM_WEB_APP_URL", "https://app.example.org/"):
            prepared = await save()
        self.assertEqual(prepared.status_code, 200)
        params = prepared.json()
        self.assertRegex(params["url"], r"^https://app\.example\.org/api/gifts/files/[\w-]{32}\.jpg$")
        self.assertNotIn(self.gift.code, params["url"])
        token = params["url"].split("/")[-1].removesuffix(".jpg")
        self.throttle.assert_awaited_with("gift:file:" + token, image, ex=120)
        with patch.object(gifts.async_redis, "get", AsyncMock(return_value=image)) as read:
            head = await self.client.head(params["url"])
            self.assertEqual(head.status_code, 200)
            self.assertFalse(head.content)
            self.assertEqual(int(head.headers["content-length"]), len(image))
            result = await self.client.get(params["url"])
            self.assertEqual(result.content, image)
            self.assertEqual(result.headers["content-type"], "image/jpeg")
            self.assertEqual(result.headers["content-disposition"], f'attachment; filename="{params["file_name"]}"')
            self.assertEqual(result.headers["access-control-allow-origin"], "https://web.telegram.org")
            self.assertIn("no-store", result.headers["cache-control"])
            read.assert_awaited_with("gift:file:" + token)
            read.return_value = None
            self.assertEqual((await self.client.get(params["url"])).status_code, 404)
        self.assertIsNone(self.gift.claimed_by)
        self.gift.claimed_by = 987
        self.assertEqual((await save()).status_code, 409)
        self.copy.assert_not_awaited()
        self.prepare.assert_not_awaited()
