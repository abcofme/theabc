from contextlib import suppress
from datetime import datetime
import html
from pathlib import Path, PurePath
from time import monotonic

from aiogram.exceptions import TelegramAPIError, TelegramBadRequest, TelegramNotFound
from aiogram.filters import Command, CommandObject, CommandStart, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.methods import EditMessageCaption, SendAnimation, SendPhoto, SendWidget
from aiogram.types import Message, CallbackQuery, FSInputFile, InlineKeyboardButton, InlineKeyboardMarkup, InputMediaPhoto, InputMediaVideo
from aiogram.utils.i18n import gettext
from loguru import logger

from backend.database.models import User
from backend.database.patterns.dao import DataAccessObject
from backend.friends import befriend, inviter_from_payload
from backend.telegram.banners import WINTER_WELCOME, banner_path, winter_welcome_widget
from backend.telegram.notify import greet_new_friend
from backend.telegram.bot import dp, bot
from backend.telegram.contact_replies import contact_reply_button
from backend.telegram.callback_data.profile import (
    AboutDiary, AboutProject, AboutTests, ContactTopic, ContactTopicChoice, MainMenu, Psychologist, TechSupport,
    TestCategoryDesc, TestsSupport, TestsVideo,
)
from backend.referrals import capture_referral
from backend.telegram.keyboards.start import (
    about_diary_kb, contact_back_kb, contact_topics, contact_topics_kb, menu_kb, open_tests_kb, start_kb, tests_back_btn,
)
from backend.telegram.states.user import TechStates
from backend.telegram.utils.media import send_cached_media
from backend.telegram.utils.message import (
    schedule_message_edition,
    delete_pending_messages,
    delete_editing_message
)
from paths import IMAGES
from settings import settings


DETAILS_VIDEO = Path(IMAGES.parent / "videos" / "details.mp4")


SYSTEM_TEXT = """<b>Чем «Азбука Я» отличается от чата с ИИ?</b>

В чате с ИИ многое зависит от вопроса. В дневнике достаточно описать событие и свою реакцию.

<blockquote>Снова соглашаюсь помочь, а потом злюсь, что на свои дела нет времени.</blockquote>

Вместе со специалистами мы создали модель, охватывающую <b>все оси личности</b>, от темперамента до ценностей. Сопоставляя запись с ответами на тесты, дневник помогает заметить, что ты упускаешь из виду.

<b>Что покажет «Зеркало»?</b>
Хочется и помочь, и оставить время для себя. Думаешь ли ты о своих планах, прежде чем сказать «да»?

<b>Как проверить?</b>
Попробуй сказать «Я сверюсь с планами и отвечу позже». Захочется ли согласиться после паузы? В отчётах видно, когда эта реакция повторяется.

<b>Как работает система безопасности?</b>
Правила запрещают ИИ выдумывать события и приписывать тебе мотивы. Перед ответом дневник проходит цикл самопроверки — от разбора записи до выводов. Он отделяет факты от предположений, а если деталей не хватает, задаёт уточняющие вопросы."""

TESTS_TEXT = """<b>Что покажут тесты?</b>

Тебе трудно отказать в любой просьбе или только тогда, когда просит кто-то важный для тебя? Пять групп тестов помогают посмотреть на одну и ту же ситуацию с разных сторон.

<b>Темперамент</b> — в каком темпе тебе комфортно действовать и как легко переключаться между делами.

<b>Личность</b> — какие черты проявляются в сложных ситуациях и как ты справляешься с напряжением.

<b>Самооценка</b> — как ты оцениваешь свои возможности и чего от себя ждёшь.

<b>Общительность</b> — как ты выстраиваешь отношения и отстаиваешь своё мнение.

<b>Профориентация</b> — какие занятия тебе интересны и что мотивирует тебя в работе.

<b>Начни с любого теста.</b> Все тесты бесплатны. Уже после первого дневник сможет учесть твои ответы при разборе записи."""


CONTACT_PROMPTS = {
    ContactTopic.SUPPORT: "Опиши, что не работает или какой вопрос возник. Можно отправить скриншот с подписью.",
    ContactTopic.PARTNERSHIP: "Расскажи о себе или своей организации и предложи, как мы можем сотрудничать.",
    "Подбор психолога": "Расскажи, с каким вопросом тебе нужна помощь и какой формат встреч тебе удобен.",
    "Подбор обучения": "Напиши, какое направление тебя интересует и чему ты хочешь научиться.",
}
contact_isolation = dp.storage.create_isolation()
_widget_retry_after = 0.0


async def send_winter_welcome(chat_id: int, keyboard: InlineKeyboardMarkup) -> Message | None:
    global _widget_retry_after
    if monotonic() >= _widget_retry_after:
        try:
            widget_html, letters = winter_welcome_widget()
            return await bot(SendWidget(
                chat_id=chat_id,
                html=widget_html,
                public_data=letters,
                width=400,
                # Подпись видна и в старых клиентах. Внизу стрелки указывают на кнопку.
                caption="Все тесты бесплатны.",
                show_caption_above_media=True,
                reply_markup=keyboard,
            ))
        except FileNotFoundError:
            logger.exception("Не найден файл виджета приветствия")
        except (TelegramBadRequest, TelegramNotFound) as exc:
            # Ограничение для обычных ботов, даже в личных чатах (tdlib/telegram-bot-api#947).
            if "INPUT_MEDIA_WIDGET_NOT_ALLOWED" in exc.message:
                _widget_retry_after = monotonic() + 600
            logger.warning("Telegram отклонил виджет приветствия, отправляем анимацию: {}", exc.message)

    async def animate(file: str | FSInputFile) -> Message:
        return await bot(SendAnimation(
            chat_id=chat_id, animation=file, width=1122, height=1402, duration=12, reply_markup=keyboard,
        ))

    try:
        return await send_cached_media(bot.id, WINTER_WELCOME.with_suffix(".mp4"), animate)
    except (FileNotFoundError, TelegramBadRequest, TelegramNotFound) as exc:
        logger.warning("Анимация приветствия недоступна, отправляем фото: {}", exc)
        return None


async def send_section_card(user: User, image: PurePath, caption: str | None, keyboard: InlineKeyboardMarkup) -> Message:
    async def send(photo: str | FSInputFile) -> Message:
        return await bot(SendPhoto(
            chat_id=user.id,
            photo=photo,
            caption=caption,
            show_caption_above_media=bool(caption),
            reply_markup=keyboard,
        ))

    msg = await send_winter_welcome(user.id, keyboard) if image == WINTER_WELCOME else None
    if msg is None:
        msg = await send_cached_media(bot.id, image, send)
    await schedule_message_edition(user, msg)
    return msg


@dp.message(CommandStart())
async def start_handler(
        message: Message, command: CommandObject, user: User, state: FSMContext, dao: DataAccessObject
):
    payload = command.args
    if payload and not user.has_opened_app:
        async with dao.session.begin():
            await dao.session.refresh(user, with_for_update={"key_share": True})
            await capture_referral(dao.session, user, payload, now=datetime.utcnow())

    # Приветствие только после подтверждения дружбы
    inviter_id = inviter_from_payload(payload)
    if inviter_id and await befriend(dao.session, user.id, inviter_id, payload):
        await greet_new_friend(user, inviter_id)

    await delete_pending_messages(user)
    await delete_editing_message(user)
    await state.clear()

    await send_section_card(user, banner_path("приветствие"), None, start_kb())


@dp.callback_query(MainMenu.filter())
async def start_callback(
        callback: CallbackQuery, user: User, state: FSMContext
):
    await delete_pending_messages(user)
    await state.clear()
    await show_intro_step(callback, user, banner_path("приветствие"), None, start_kb())


async def edit_details_video(message: Message, video: str | FSInputFile, *, from_tests: bool) -> Message | bool:
    return await bot(message.edit_media(
        media=InputMediaVideo(
            media=video,
            width=1072,
            height=1920,
            duration=139,
            caption="<b>Как это работает изнутри</b>",
            show_caption_above_media=True,
            supports_streaming=True,
        ),
        reply_markup=InlineKeyboardMarkup(inline_keyboard=[[tests_back_btn]]) if from_tests else menu_kb(),
    ), request_timeout=120)


@dp.callback_query(TestsVideo.filter())
@dp.callback_query(AboutProject.filter())
async def about_project_callback(callback: CallbackQuery):
    if not isinstance(callback.message, Message) or not DETAILS_VIDEO.is_file():
        await callback.answer("Видео пока недоступно.", show_alert=True)
        return

    await callback.answer("Открываю видео…")
    message = callback.message

    async def send(video: str | FSInputFile) -> Message | bool:
        return await edit_details_video(message, video, from_tests=callback.data == TestsVideo().pack())

    try:
        await send_cached_media(bot.id, DETAILS_VIDEO, send)
    except TelegramBadRequest as exc:
        if "message is not modified" not in exc.message:
            raise


async def show_intro_step(
        callback: CallbackQuery, user: User, path: PurePath, caption: str | None, keyboard: InlineKeyboardMarkup,
) -> Message | None:
    message = callback.message
    if not isinstance(message, Message) or message.chat.id != user.id:
        await callback.answer("Открой знакомство с дневником через /start.", show_alert=True)
        return
    await callback.answer()

    # editMessageMedia не поддерживает переход между виджетом и фото.
    # Убираем старую карточку только после успешной отправки новой.
    if message.widget or path == WINTER_WELCOME:
        card = await send_section_card(user, path, caption, keyboard)
        with suppress(TelegramAPIError):
            await bot.delete_message(chat_id=user.id, message_id=message.message_id)
        return card

    async def edit(file: str | FSInputFile) -> Message | bool:
        media = InputMediaPhoto(media=file, caption=caption, show_caption_above_media=bool(caption))
        return await bot.edit_message_media(
            chat_id=user.id, message_id=message.message_id, media=media, reply_markup=keyboard,
        )

    try:
        await send_cached_media(bot.id, path, edit)
    except TelegramBadRequest as exc:
        if "message is not modified" in exc.message.lower():
            return message
        # Старые сообщения Telegram может уже не разрешить редактировать.
        return await send_section_card(user, path, caption, keyboard)
    await schedule_message_edition(user, message)
    return message


@dp.callback_query(AboutDiary.filter())
async def about_diary_callback(callback: CallbackQuery, user: User):
    await show_intro_step(callback, user, banner_path("система"), SYSTEM_TEXT, about_diary_kb())


@dp.callback_query(AboutTests.filter())
async def about_tests_callback(callback: CallbackQuery, user: User, state: FSMContext):
    # После возврата из «Связи» обычные сообщения больше не считаются обращениями.
    if await state.get_state() == TechStates.message.state:
        async with contact_isolation.lock(state.key):
            await state.clear()
    keyboard = open_tests_kb(has_details_video=DETAILS_VIDEO.is_file())
    await show_intro_step(callback, user, banner_path("о_тестах"), TESTS_TEXT, keyboard)


# Описания категорий по кнопкам из прежних сообщений.
@dp.callback_query(TestCategoryDesc.filter())
async def TestCategoryDesc_callback(callback: CallbackQuery, callback_data: TestCategoryDesc, user: User, state: FSMContext):
    await callback.answer()
    await callback.message.delete()
    await delete_pending_messages(user)
    await delete_editing_message(user)
    
    descriptions = {
        "Личность": (
            "<b>Личность</b>\n\n"
            "<blockquote>Какие привычки и сценарии повторяются в твоей жизни? "
            "Что для тебя по-настоящему важно?</blockquote>\n\n"
            "<u>Что покажут тесты</u>\n"
            "Какие <b>сильные стороны</b> помогают тебе и с какими особенностями стоит научиться работать."
        ),
        "Самооценка": (
            "<b>Самооценка</b>\n\n"
            "<blockquote>Как ты воспринимаешь себя? Что замечают окружающие?</blockquote>\n\n"
            "<u>Что покажут тесты</u>\n"
            "Какие ожидания давят на тебя и на какие <b>собственные принципы</b> ты можешь опереться."
        ),
        "Темперамент": (
            "<b>Темперамент</b>\n\n"
            "Темперамент — <b>фундамент твоей психики</b>. Тест выявляет врождённые свойства, "
            "которые не меняются и остаются с тобой навсегда.\n\n"
            "<u>Что покажут тесты</u>\n"
            "<blockquote>Почему ты по-разному реагируешь в напряжённых и радостных ситуациях "
            "и как учитывать свой темперамент в обычной жизни.</blockquote>"
        ),
        "Общительность": (
            "<b>Общительность</b>\n\n"
            "<blockquote>Вспомни недавний разговор. В какой момент тебе захотелось в него включиться?</blockquote>\n\n"
            "<u>Что покажут тесты</u>\n"
            "Какой <b>стиль общения</b> тебе подходит и в каких разговорах ты охотнее проявляешь инициативу."
        ),
        "Профориентация": (
            "<b>Профориентация</b>\n\n"
            "<blockquote>Какие задачи дают тебе энергию, а какие выматывают?</blockquote>\n\n"
            "<u>Что покажут тесты</u>\n"
            "К каким видам работы тебя тянет и во что хочется вкладываться.\n\n"
            "<u>Какие отчёты дополнят результат</u>\n"
            "<blockquote expandable><b>«Энергия»</b> покажет, какие задачи дают силы, а какие их забирают.\n"
            "<b>«Чувство компетентности»</b> поможет понять, какую ответственность ты можешь взять на себя.\n"
            "Сопоставь выводы отчётов с записями о своей работе в дневнике.</blockquote>"
        ),
    }
    
    text = descriptions.get(callback_data.name, "Описание не найдено.")
    
    image_path = banner_path(callback_data.name.lower() if callback_data.name in descriptions else "о_тестах")

    await send_section_card(user, image_path, text, open_tests_kb(from_category=True))

@dp.callback_query(Psychologist.filter())
async def Psychologist_callback(
        callback: CallbackQuery, user: User, state: FSMContext
):
    await bot.send_message(
        chat_id=settings.REQUESTS_CHAT_ID,
        text=gettext("messages.psychologist.request_success.for_chat").format(
            user_id=user.id,
            username=f"@{user.username}" if user.username else "нет",
            name=html.escape(user.tg_first_name or "нет")
        )
    )
    await callback.answer(
        show_alert=True,
        text=gettext("messages.psychologist.request_success.for_user")
    )


@dp.message(Command("support"))
@dp.callback_query(TechSupport.filter())
@dp.callback_query(TestsSupport.filter())
async def open_support(event: Message | CallbackQuery, user: User, state: FSMContext):
    from_tests = isinstance(event, CallbackQuery) and event.data == TestsSupport().pack()
    async with contact_isolation.lock(state.key):
        instruction = "Выбери тему и напиши сообщение в этот чат."
        if not settings.CONTACT_DESTINATIONS:
            instruction = "Выбери тему или напиши сообщение прямо в этот чат."
        text = f"<b>Связь</b>\n\n{instruction} Можно отправить скриншот с подписью."
        keyboard = contact_topics_kb(from_tests=from_tests)
        if isinstance(event, CallbackQuery):
            card = await show_intro_step(event, user, banner_path("связь"), text, keyboard)
            if not card:
                return
        else:
            await delete_pending_messages(user)
            await delete_editing_message(user)
            card = await send_section_card(user, banner_path("связь"), text, keyboard)
        await state.set_data({"contact_card_id": card.message_id, "from_tests": from_tests})
        await state.set_state(TechStates.message)


async def edit_contact_card(chat_id: int, message_id: int, text: str, keyboard: InlineKeyboardMarkup) -> None:
    await bot(EditMessageCaption(
        chat_id=chat_id,
        message_id=message_id,
        caption=text,
        show_caption_above_media=True,
        reply_markup=keyboard,
    ))


@dp.callback_query(ContactTopicChoice.filter())
async def contact_topic_callback(
        callback: CallbackQuery, callback_data: ContactTopicChoice, user: User, state: FSMContext
):
    topic = next((
        label for label in contact_topics()
        if callback_data.topic in (label, ContactTopicChoice.for_label(label).topic)
    ), None)
    if topic is None:
        await open_support(callback, user, state)
        return

    async with contact_isolation.lock(state.key):
        data = await state.get_data()
        if not isinstance(callback.message, Message) or data.get("contact_card_id") != callback.message.message_id:
            await callback.answer("Открой раздел «Связь» ещё раз.")
            return
        await callback.answer()
        prompt = CONTACT_PROMPTS.get(topic, "Напиши, с чем хочешь обратиться. Можно отправить скриншот с подписью.")
        await edit_contact_card(
            callback.message.chat.id, callback.message.message_id,
            f"<b>{html.escape(topic)}</b>\n\n{prompt}", contact_back_kb(from_tests=data.get("from_tests", False)),
        )
        await state.update_data(contact_topic=topic)


@dp.message(StateFilter(TechStates.message))
async def TechStatesMessage_handler(
        message: Message, user: User, state: FSMContext
):
    async with contact_isolation.lock(state.key):
        if await state.get_state() == TechStates.message.state:
            await send_contact_request(message, user, state)


async def send_contact_request(message: Message, user: User, state: FSMContext) -> None:
    if message.media_group_id or not (message.text or message.caption or message.photo or message.document):
        await message.answer("Отправь текст, один скриншот или один файл отдельным сообщением.")
        return

    data = await state.get_data()
    topic = data.get("contact_topic", "")
    if topic == "Поддержка":
        topic = ContactTopic.SUPPORT.value
    destination = settings.CONTACT_DESTINATIONS.get(topic)
    if settings.CONTACT_DESTINATIONS and destination is None:
        await message.answer(
            "Выбери тему, затем отправь сообщение ещё раз.",
            reply_markup=contact_back_kb(from_tests=data.get("from_tests", False)),
        )
        return

    topic = topic or ContactTopic.SUPPORT.value
    chat_id = destination.chat_id if destination else settings.SUPPORT_CHAT_ID
    thread_id = destination.message_thread_id if destination else None
    username = f"@{user.username}" if user.username else "нет"
    profile_url = f"https://t.me/{user.username}" if user.username else f"tg://user?id={user.id}"
    notice = gettext("messages.tech_support.request_success.for_chat").format(
        user_id=user.id,
        username=html.escape(username),
        name=html.escape(user.tg_first_name or "нет"),
        topic=html.escape(topic),
        request=html.escape(message.text or ""),
    )

    is_text_notice = bool(message.text) and len(notice.encode("utf-16-le")) <= 2 * 4096
    author = username if user.username else str(user.id)
    profile_label = "Открыть личный чат" if is_text_notice else f"Личный чат · {author} · {topic}"
    buttons = [[InlineKeyboardButton(text=profile_label, url=profile_url)]]
    if chat_id < 0:
        buttons.insert(0, [await contact_reply_button(message, chat_id)])
    reply_markup = InlineKeyboardMarkup(inline_keyboard=buttons)

    try:
        # Копирование сохраняет вложение, подпись и длинный текст целиком.
        if is_text_notice:
            await bot.send_message(
                chat_id=chat_id,
                message_thread_id=thread_id,
                text=notice,
                reply_markup=reply_markup,
            )
        else:
            await bot.copy_message(
                chat_id=chat_id,
                message_thread_id=thread_id,
                from_chat_id=message.chat.id,
                message_id=message.message_id,
                reply_markup=reply_markup,
            )
    except TelegramAPIError as exc:
        if isinstance(exc, TelegramBadRequest) and "chat not found" in exc.message.lower():
            logger.warning("Telegram не нашёл чат для темы «{}»", topic)
            await message.answer("Чат команды временно недоступен. Напиши нам на info@abcofme.ru.")
        else:
            logger.warning("Не удалось отправить обращение: {}", type(exc).__name__)
            await message.answer("Не удалось отправить обращение. Попробуй ещё раз или напиши нам на info@abcofme.ru.")
        return

    if await state.get_state() == TechStates.message.state:
        await state.clear()
    text = gettext("messages.tech_support.request_success.for_user")
    keyboard = contact_back_kb(sent=True, from_tests=data.get("from_tests", False))
    await confirm_contact_request(message, data.get("contact_card_id"), text, keyboard)


async def confirm_contact_request(
        message: Message, card_id: int | None, text: str, keyboard: InlineKeyboardMarkup
) -> None:
    if card_id is not None:
        try:
            await edit_contact_card(message.chat.id, card_id, text, keyboard)
            return
        except TelegramAPIError:
            pass
    await message.answer(text, reply_markup=keyboard)
