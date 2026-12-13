import asyncio
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from aiogram.exceptions import TelegramBadRequest
from aiogram.methods import AnswerCallbackQuery, EditMessageMedia, SendPhoto, SendVideo
from aiogram.types import CallbackQuery, Chat, Message, User
from aiogram.utils.i18n import I18n

from paths import LOCALES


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

    def _buttons(self, method):
        rows = method.reply_markup.inline_keyboard
        self.assertEqual([len(row) for row in rows], [1, 1])
        return rows[0][0], rows[1][0]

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
        self.user = SimpleNamespace(id=42)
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
        with patch.object(start, "WELCOME_VIDEO") as video:
            for has_video in (True, False):
                video.is_file.return_value = has_video
                video.name = "welcome.mp4"
                await start.send_welcome(self.user)
                welcome = self.session.await_args.args[1]
                self.assertIsInstance(welcome, SendVideo if has_video else SendPhoto)
                diary, button = self._buttons(welcome)
                self.assertEqual(diary.text, "Личный дневник")
                self.assertEqual(diary.web_app.url, "https://app.example/")
                self.assertEqual(button.text, "Уникальная психологическая система")
                self.assertEqual(button.callback_data, "about_diary")

        for caption, label, previous in [
            (start.SYSTEM_TEXT, "Что покажут тесты?", "main_menu"),
            (start.TESTS_TEXT, "Открыть тесты", "about_diary"),
        ]:
            self.session.reset_mock()
            await self._click(start, button.callback_data)
            answer, edit = [call.args[1] for call in self.session.await_args_list]
            self.assertIsInstance(answer, AnswerCallbackQuery)
            self.assertIsInstance(edit, EditMessageMedia)
            self.assertEqual((edit.chat_id, edit.message_id), (42, 7))
            self.assertEqual(edit.media.caption, caption)
            self.assertLessEqual(len(caption.encode("utf-16-le")), 2 * 1024)
            self.assertTrue(edit.media.show_caption_above_media)
            button, back = self._buttons(edit)
            self.assertEqual(button.text, label)
            self.assertEqual((back.text, back.callback_data), ("← Назад", previous))
        self.assertEqual(button.web_app.url, "https://app.example/?tab=tests")

        await self._click(start, back.callback_data)
        system = self.session.await_args.args[1]
        self.assertEqual(system.media.caption, start.SYSTEM_TEXT)
        _, back = self._buttons(system)
        with patch.object(start, "WELCOME_VIDEO") as video:
            video.name = "welcome.mp4"
            for has_video in (True, False):
                video.is_file.return_value = has_video
                await self._click(start, back.callback_data)
                home = self.session.await_args.args[1]
                self.assertIsInstance(home, EditMessageMedia)
                self.assertEqual(home.message_id, self.message.message_id)
                self.assertEqual(home.media.type, "video" if has_video else "photo")
                self.assertEqual(home.media.caption, start.START_TEXT)
                self.assertEqual(home.reply_markup, welcome.reply_markup)
        self.state.clear.assert_awaited()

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
                tests, back = self._buttons(fallback)
                self.assertEqual(tests.web_app.url, "https://app.example/?tab=tests")
                self.assertEqual(back.callback_data, "about_diary")


if __name__ == "__main__":
    unittest.main()
