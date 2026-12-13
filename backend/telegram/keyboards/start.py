from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from aiogram.types.web_app_info import WebAppInfo
from aiogram.utils.i18n import gettext
from aiogram.utils.keyboard import InlineKeyboardBuilder

from backend.telegram.callback_data.profile import (
    AboutDiary, AboutTests, ContactTopic, ContactTopicChoice, MainMenu, Psychologist, TechSupport,
)
from settings import settings

psychologist_btn = InlineKeyboardButton(
    text=gettext("buttons.psychologist"),
    callback_data=Psychologist().pack()
)

main_menu_btn = InlineKeyboardButton(
    text="← Назад",
    callback_data=MainMenu().pack()
)


def start_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(
        text="Уникальная психологическая система", callback_data=AboutDiary().pack(), style="primary",
    )]])


def about_diary_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(
        text="Что покажут тесты?", callback_data=AboutTests().pack(), style="primary",
    )]])


def open_tests_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(
        text="Открыть тесты", web_app=WebAppInfo(url=settings.telegram_web_app_url + "?tab=tests"), style="primary",
    )]])


def menu_kb() -> InlineKeyboardMarkup:
    buttons = [
        [main_menu_btn],
    ]
    return InlineKeyboardBuilder(buttons).as_markup()


def contact_topics() -> tuple[str, ...]:
    return tuple(settings.CONTACT_DESTINATIONS) or tuple(topic.value for topic in ContactTopic)


def contact_topics_kb() -> InlineKeyboardMarkup:
    builder = InlineKeyboardBuilder()
    for label in contact_topics():
        builder.button(text=label, callback_data=ContactTopicChoice.for_label(label))
    builder.adjust(1)
    builder.row(main_menu_btn)
    return builder.as_markup()


def contact_back_kb(text: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text=text, callback_data=TechSupport().pack())],
        [InlineKeyboardButton(text="← В меню", callback_data=MainMenu().pack())],
    ])
