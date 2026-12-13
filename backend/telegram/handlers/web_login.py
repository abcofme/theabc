from html import escape
from urllib.parse import urlsplit

from aiogram import F
from aiogram.filters import CommandObject, CommandStart
from aiogram.types import CallbackQuery, Message
from aiogram.utils.keyboard import InlineKeyboardBuilder

from backend.database.models import User
from backend.telegram.bot import dp
from backend.telegram.callback_data.start import WebLogin
from backend.telegram.keyboards.start import main_menu_btn, menu_kb
from backend.web_auth import LOGIN_PREFIX, confirm_login, parse_login_code
from settings import settings

SITE = urlsplit(settings.WEB_APP_URL).netloc
EXPIRED_TEXT = "<b>Ссылка для входа устарела</b>\n\nНажми <b>«Войти через Telegram»</b> на сайте ещё раз."


# Сайт и установленное приложение входят через бота (backend/web_auth.py). Ссылку могут подсунуть,
# поэтому вход — только после явного подтверждения. Обработчик стоит раньше общего /start
@dp.message(CommandStart(deep_link=True, magic=F.args.startswith(LOGIN_PREFIX)))
async def web_login_handler(message: Message, command: CommandObject):
    code = command.args.removeprefix(LOGIN_PREFIX)
    if not parse_login_code(code):
        await message.answer(EXPIRED_TEXT, reply_markup=menu_kb())
        return
    keyboard = InlineKeyboardBuilder()
    keyboard.button(text="Войти", callback_data=WebLogin(code=code))
    keyboard.row(main_menu_btn)
    await message.answer(
        "<b>Вход в «Азбуку Я»</b>\n"
        f"<u>Сайт</u> · <code>{escape(SITE, quote=False)}</code>\n\n"
        "Нажми <b>«Войти»</b>, и дневник откроется в браузере под этим аккаунтом Telegram.\n\n"
        "<blockquote><b>Если это не ты</b>\nОставь запрос без ответа.</blockquote>",
        reply_markup=keyboard.as_markup(),
    )


@dp.callback_query(WebLogin.filter())
async def web_login_confirm(callback: CallbackQuery, callback_data: WebLogin, user: User):
    await callback.answer()
    if not await confirm_login(callback_data.code, user.id):
        await callback.message.edit_text(EXPIRED_TEXT, reply_markup=menu_kb())
        return
    await callback.message.edit_text(
        "<b>Вход подтверждён</b>\n\nВозвращайся в браузер — дневник уже открывается.", reply_markup=menu_kb(),
    )
