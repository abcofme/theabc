import asyncio
import os
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from aiogram.exceptions import TelegramBadRequest
from aiogram.fsm.context import FSMContext
from aiogram.fsm.storage.base import StorageKey
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.methods import AnswerCallbackQuery, EditMessageCaption, EditMessageMedia, SendPhoto
from aiogram.types import CallbackQuery, Chat, Message, User
from aiogram.utils.i18n import I18n

from paths import IMAGES, LOCALES


class TelegramWebAppTest(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        config = {
            "BOT_TOKEN": "123456789:offline-test-token", "WEB_APP_URL": "https://entry.example/",
            "TELEGRAM_API_URL": "", "TELEGRAM_API_CA_FILE": "",
            "ACCOUNT_ID": "test", "SECRET_KEY": "test", "BOT_LINK": "https://t.me/example",
            "REQUESTS_CHAT_ID": "1", "SUPPORT_CHAT_ID": "1", "POSTGRES_DB": "test",
            "POSTGRES_HOST": "localhost", "POSTGRES_PORT": "5432", "POSTGRES_USER": "test",
            "POSTGRES_PASSWORD": "test", "REDIS_PORT": "6379", "REDIS_DB": "0",
            "REDIS_HOST": "localhost", "REDIS_PASSWORD": "test",
        }
        with patch.dict(os.environ, config):
            from settings import Settings, settings
            from backend.telegram.web_app import configure_web_app_menu
        cls.Settings = Settings
        cls.settings = settings
        cls.configure_menu = staticmethod(configure_web_app_menu)

    def test_separate_launch_origin_keeps_browser_url(self):
        config = self.Settings.model_construct(
            WEB_APP_URL="https://entry.example/", TELEGRAM_WEB_APP_URL="https://app.example/",
        )
        self.assertEqual(config.telegram_web_app_url, "https://app.example/")
        self.assertEqual(config.WEB_APP_URL, "https://entry.example/")

    def test_existing_installations_keep_their_launch_url(self):
        config = self.Settings.model_construct(WEB_APP_URL="https://entry.example/")
        self.assertEqual(config.telegram_web_app_url, "https://entry.example/")

    async def test_menu_opens_final_origin(self):
        bot = AsyncMock()
        with patch.object(self.settings, "TELEGRAM_WEB_APP_URL", "https://app.example/"):
            await self.configure_menu(bot)
        button = bot.set_chat_menu_button.await_args.kwargs["menu_button"]
        self.assertEqual(button.type, "web_app")
        self.assertEqual(button.web_app.url, "https://app.example/")
        self.assertEqual(button.text, "Открыть дневник")

    async def test_menu_is_untouched_without_explicit_configuration(self):
        bot = AsyncMock()
        with patch.object(self.settings, "TELEGRAM_WEB_APP_URL", ""):
            await self.configure_menu(bot)
        bot.set_chat_menu_button.assert_not_awaited()

    def test_banner_season_ends_at_moscow_midnight_and_does_not_repeat(self):
        from backend.telegram.banners import banner_path

        permanent = Path(IMAGES) / "приветствие.jpg"
        winter = Path(IMAGES) / "winter" / permanent.name
        for utc, expected in [
            (datetime(2026, 12, 13, 20, 59, 59), permanent),
            (datetime(2026, 12, 13, 21), winter),
            (datetime(2027, 1, 14, 20, 59, 59), winter),
            (datetime(2027, 1, 14, 21), permanent),
            (datetime(2027, 12, 31), permanent),
        ]:
            with self.subTest(utc=utc):
                self.assertEqual(banner_path("приветствие", now=utc.replace(tzinfo=timezone.utc)), expected)

    def test_each_banner_has_a_distinct_winter_and_permanent_image(self):
        from backend.telegram.banners import banner_path

        for name in ("приветствие", "система", "о_тестах", "связь", "о_дневнике",
                     "личность", "общительность", "профориентация", "самооценка", "темперамент"):
            with self.subTest(name=name):
                winter = banner_path(name, now=datetime(2027, 1, 1, tzinfo=timezone.utc)).read_bytes()
                permanent = banner_path(name, now=datetime(2027, 1, 15, tzinfo=timezone.utc)).read_bytes()
                self.assertNotEqual(winter, permanent)
                for image in (winter, permanent):
                    self.assertTrue(image.startswith(b"\xff\xd8") and image.endswith(b"\xff\xd9"))

    def _buttons(self, method):
        rows = method.reply_markup.inline_keyboard
        self.assertTrue(all(len(row) == 1 for row in rows))
        return [row[0] for row in rows]

    def _intro(self):
        with patch.object(self.settings, "BOT_TOKEN", "123456789:offline-test-token"), I18n(path=LOCALES).context():
            from backend.telegram.handlers import start

        async def cached_media(bot_id, path, send):
            return await send("cached-" + path.name)

        self.enterContext(patch.object(start, "send_cached_media", cached_media))
        self.enterContext(patch.object(start, "schedule_message_edition", new_callable=AsyncMock))
        self.enterContext(patch.object(start, "delete_pending_messages", new_callable=AsyncMock))
        self.enterContext(patch.object(self.settings, "TELEGRAM_WEB_APP_URL", "https://app.example/"))
        self.session = self.enterContext(patch.object(start.bot, "session", new_callable=AsyncMock))
        self.video = self.enterContext(patch.object(start, "DETAILS_VIDEO"))
        self.video.name = "details.mp4"
        self.video.is_file.return_value = True
        self.user = SimpleNamespace(id=42, username=None, tg_first_name="Тест")
        self.state = AsyncMock()
        self.message = Message(message_id=7, chat=Chat(id=42, type="private"), date=1)
        self.session.return_value = self.message
        return start

    async def _click(self, start, data):
        callback = CallbackQuery(
            id="query", from_user=User(id=42, is_bot=False, first_name="Тест"),
            chat_instance="instance", message=self.message, data=data,
        ).as_(start.bot)
        await start.dp.callback_query.trigger(callback, user=self.user, state=self.state)

    async def test_welcome_opens_diary_directly_or_steps_through_tests_and_back(self):
        start = self._intro()
        message = self.message.model_copy(update={"text": "/start"}).as_(start.bot)
        with patch.object(start, "delete_editing_message", new_callable=AsyncMock):
            await start.dp.message.trigger(message, user=self.user, state=self.state, dao=AsyncMock(), bot=start.bot)
        self.session.assert_awaited_once()
        welcome = self.session.await_args.args[1]
        self.assertIsInstance(welcome, SendPhoto)
        self.assertEqual(welcome.photo, "cached-приветствие.jpg")
        self.assertIsNone(welcome.caption)
        diary, button = self._buttons(welcome)
        self.assertEqual(diary.text, "Личный дневник")
        self.assertEqual(diary.web_app.url, "https://app.example/")
        self.assertEqual(button.text, "Уникальная система")
        self.assertEqual(button.callback_data, "about_diary")

        for image, caption, label, previous in [
            ("система.jpg", start.SYSTEM_TEXT, "Что покажут тесты?", "main_menu"),
            ("о_тестах.jpg", start.TESTS_TEXT, "Открыть тесты", "about_diary"),
        ]:
            self.session.reset_mock()
            await self._click(start, button.callback_data)
            answer, edit = [call.args[1] for call in self.session.await_args_list]
            self.assertIsInstance(answer, AnswerCallbackQuery)
            self.assertIsInstance(edit, EditMessageMedia)
            self.assertEqual((edit.chat_id, edit.message_id), (42, 7))
            self.assertEqual(edit.media.media, "cached-" + image)
            self.assertEqual(edit.media.caption, caption)
            self.assertLessEqual(len(caption.encode("utf-16-le")), 2 * 1024)
            self.assertTrue(edit.media.show_caption_above_media)
            button, *options, back = self._buttons(edit)
            expected = ["Как это работает изнутри", "Связь"] if caption == start.TESTS_TEXT else []
            self.assertEqual([item.text for item in options], expected)
            self.assertEqual(button.text, label)
            self.assertEqual((back.text, back.callback_data), ("← Назад", previous))
        self.assertEqual(button.web_app.url, "https://app.example/?tab=tests")

        await self._click(start, back.callback_data)
        system = self.session.await_args.args[1]
        self.assertEqual(system.media.media, "cached-система.jpg")
        self.assertEqual(system.media.caption, start.SYSTEM_TEXT)
        _, back = self._buttons(system)
        await self._click(start, back.callback_data)
        home = self.session.await_args.args[1]
        self.assertIsInstance(home, EditMessageMedia)
        self.assertEqual(home.message_id, self.message.message_id)
        self.assertEqual(home.media.type, "photo")
        self.assertEqual(home.media.media, welcome.photo)
        self.assertIsNone(home.media.caption)
        self.assertEqual(home.reply_markup, welcome.reply_markup)
        self.state.clear.assert_awaited()

    async def test_tests_video_and_legacy_video_return_to_their_own_menus(self):
        start = self._intro()
        await self._click(start, "about_tests")
        tests = self.session.await_args.args[1]
        _, video, _, _ = self._buttons(tests)
        await self._click(start, video.callback_data)
        player = self.session.await_args.args[1]
        self.assertIsInstance(player, EditMessageMedia)
        self.assertEqual(player.message_id, self.message.message_id)
        self.assertEqual(player.media.type, "video")
        self.assertEqual(player.media.media, "cached-details.mp4")
        self.assertTrue(player.media.supports_streaming)
        self.assertIn(video.text, player.media.caption)
        back, = self._buttons(player)
        self.assertEqual(back.text, "← Назад")
        await self._click(start, back.callback_data)
        self.assertEqual(self.session.await_args.args[1].reply_markup, tests.reply_markup)
        await self._click(start, "about_project")
        legacy_back, = self._buttons(self.session.await_args.args[1])
        self.assertEqual(legacy_back.callback_data, "main_menu")

        self.video.is_file.return_value = False
        await self._click(start, "about_tests")
        self.assertEqual([b.text for b in self._buttons(self.session.await_args.args[1])],
                         ["Открыть тесты", "Связь", "← Назад"])

    async def test_support_from_tests_returns_to_topics_then_tests_and_stops_listening(self):
        start = self._intro()
        self.state = FSMContext(MemoryStorage(), StorageKey(bot_id=1, chat_id=42, user_id=42))
        self.enterContext(patch.object(start.contact_isolation, "lock", return_value=asyncio.Lock()))
        await self._click(start, "about_tests")
        tests = self.session.await_args.args[1]
        _, _, contact, _ = self._buttons(tests)
        await self._click(start, contact.callback_data)
        card = self.session.await_args.args[1]
        self.assertIsInstance(card, EditMessageMedia)
        self.assertIn("Связь", card.media.caption)
        self.assertEqual(card.message_id, tests.message_id)
        self.assertEqual(await self.state.get_state(), start.TechStates.message.state)
        topic, *_, back = self._buttons(card)
        await self._click(start, topic.callback_data)
        prompt = self.session.await_args.args[1]
        self.assertIsInstance(prompt, EditMessageCaption)
        self.assertEqual((await self.state.get_data())["contact_topic"], topic.text)
        to_topics, _ = self._buttons(prompt)
        self.assertEqual(to_topics.text, "← Назад")
        await self._click(start, to_topics.callback_data)
        self.assertEqual(self.session.await_args.args[1].reply_markup, card.reply_markup)
        self.assertNotIn("contact_topic", await self.state.get_data())
        await self._click(start, back.callback_data)
        self.assertIsNone(await self.state.get_state())
        self.assertEqual(await self.state.get_data(), {})
        self.assertEqual(self.session.await_args.args[1].reply_markup, tests.reply_markup)

        again, to_tests = start.contact_back_kb(sent=True, from_tests=True).inline_keyboard
        self.assertEqual(again[0].callback_data, contact.callback_data)
        self.assertEqual(to_tests[0].callback_data, back.callback_data)

    async def test_back_from_login_does_not_confirm_it(self):
        start = self._intro()
        from backend.telegram.handlers import web_login

        with patch.object(web_login, "parse_login_code", return_value=True), patch.object(web_login, "confirm_login") as confirm:
            message = self.message.model_copy(update={"text": "/start login_example"}).as_(start.bot)
            await start.dp.message.trigger(message, bot=start.bot)
            login, back = self._buttons(self.session.await_args.args[1])
            self.assertEqual(login.text, "Войти")
            self.assertEqual((back.text, back.callback_data), ("← Назад", "main_menu"))
            await self._click(start, back.callback_data)
            confirm.assert_not_awaited()

    async def test_support_is_available_by_command_without_a_welcome_button(self):
        start = self._intro()
        state = AsyncMock()
        message = self.message.model_copy(update={"text": "/support"})
        with (
            patch.object(start.contact_isolation, "lock", return_value=asyncio.Lock()),
            patch.object(start, "delete_editing_message", new_callable=AsyncMock),
        ):
            await start.dp.message.trigger(message, user=self.user, state=state, bot=start.bot)
        card = self.session.await_args.args[1]
        self.assertIn("Связь", card.caption)
        self.assertEqual(card.reply_markup.inline_keyboard[-1][0].text, "← Назад")
        self.assertEqual(card.reply_markup.inline_keyboard[-1][0].callback_data, "main_menu")
        for sent in (False, True):
            buttons = start.contact_back_kb(sent=sent).inline_keyboard
            back, = [btn for row in buttons for btn in row if btn.text == "← Назад"]
            self.assertEqual(back.callback_data, "main_menu" if sent else "tech_support")
        self.assertEqual(start.open_tests_kb(from_category=True).inline_keyboard[-1][0].callback_data, "about_tests")
        state.set_state.assert_awaited_once_with(start.TechStates.message)

    async def test_repeated_tap_does_not_duplicate_a_card_and_old_messages_have_a_fallback(self):
        start = self._intro()
        for error, expected in [("message is not modified", 2), ("message can't be edited", 3)]:
            self.session.reset_mock()
            self.session.side_effect = [True, TelegramBadRequest(method=SendPhoto, message=error), self.message]
            await self._click(start, "about_tests")
            self.assertEqual(self.session.await_count, expected)
            if expected == 3:
                fallback = self.session.await_args.args[1]
                self.assertIsInstance(fallback, SendPhoto)
                self.assertEqual(fallback.caption, start.TESTS_TEXT)
                tests, video, contact, back = self._buttons(fallback)
                self.assertEqual(video.text, "Как это работает изнутри")
                self.assertEqual(contact.text, "Связь")
                self.assertEqual(tests.web_app.url, "https://app.example/?tab=tests")
                self.assertEqual(back.callback_data, "about_diary")


if __name__ == "__main__":
    unittest.main()
