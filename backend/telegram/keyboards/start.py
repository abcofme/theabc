from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from aiogram.types.web_app_info import WebAppInfo
from aiogram.utils.i18n import gettext
from aiogram.utils.keyboard import InlineKeyboardBuilder

from backend.telegram.callback_data.profile import (
    AboutDiary, AboutTests, ContactTopic, ContactTopicChoice, MainMenu, Psychologist, TechSupport, TestsSupport, TestsVideo,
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
tests_back_btn = InlineKeyboardButton(text="← Назад", callback_data=AboutTests().pack())
menu_shortcut_btn = InlineKeyboardButton(text="В меню", callback_data=MainMenu().pack())


def start_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Личный дневник", web_app=WebAppInfo(url=settings.telegram_web_app_url), style="primary")],
        [InlineKeyboardButton(text="Уникальная психологическая система", callback_data=AboutDiary().pack())],
    ])


def about_diary_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Что покажут тесты?", callback_data=AboutTests().pack(), style="primary")],
        [main_menu_btn],
    ])


def open_tests_kb(*, from_category: bool = False, has_details_video: bool = False) -> InlineKeyboardMarkup:
    rows = [[InlineKeyboardButton(
        text="Открыть тесты", web_app=WebAppInfo(url=settings.telegram_web_app_url + "?tab=tests"), style="primary",
    )]]
    if from_category:
        return InlineKeyboardMarkup(inline_keyboard=[*rows, [tests_back_btn]])
    if has_details_video:
        rows.append([InlineKeyboardButton(text="Как это работает изнутри", callback_data=TestsVideo().pack())])
    rows.append([InlineKeyboardButton(text="Связь", callback_data=TestsSupport().pack())])
    rows.append([InlineKeyboardButton(text="← Назад", callback_data=AboutDiary().pack())])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def menu_kb() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(inline_keyboard=[[main_menu_btn]])


def contact_topics() -> tuple[str, ...]:
    return tuple(settings.CONTACT_DESTINATIONS) or tuple(topic.value for topic in ContactTopic)


def contact_topics_kb(*, from_tests: bool = False) -> InlineKeyboardMarkup:
    builder = InlineKeyboardBuilder()
    for label in contact_topics():
        builder.button(text=label, callback_data=ContactTopicChoice.for_label(label))
    builder.adjust(1)
    builder.row(tests_back_btn if from_tests else main_menu_btn)
    return builder.as_markup()


def contact_back_kb(*, sent: bool = False, from_tests: bool = False) -> InlineKeyboardMarkup:
    topics = TestsSupport() if from_tests else TechSupport()
    back = tests_back_btn if from_tests else main_menu_btn
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="Написать ещё" if sent else "← Назад", callback_data=topics.pack())],
        [back if sent else menu_shortcut_btn],
    ])
