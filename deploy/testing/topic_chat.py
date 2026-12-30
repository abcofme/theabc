"""Начало разговора по выбранной теме. Маршрут подключён только на полигоне."""
import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Response
from pydantic import Field
from sqlalchemy import Table

from backend.api.routers import chat_history, diary_modes
from backend.api.security import require_same_origin, validate_twa_data

router = APIRouter()

OPENINGS = {
    "stress": "Расскажешь, что тебя так напрягает?",
    "sleep": "Что мешает тебе сейчас уснуть?",
    "energy": "Тяжёлый день? Или это уже давно тянется?",
    "thoughts": "Какая мысль всё время возвращается?",
}

GUIDANCE = """Ты уже начал разговор вопросом «{}». Не повторяй его. Реплика человека может
быть коротким ответом на него. Дальше следуй за человеком, даже если тема меняется.
Не отправляй проходить тесты, в другой раздел или в игру. Никаких шкал и обязательных шагов.
При явной связи с тем, что человек рассказал, можешь учесть одну подходящую деталь из tests
или related. Это фон, не объяснение причины и не сегодняшнее событие. Не возвращай беседу
к прошлому. Когда прямо спрашивают о результатах, опирайся на конкретный подходящий результат.
В reply короткое сообщение для телефона. Не додумывай частоту событий, количество оставшихся
дней, чужие ожидания и договорённости. Не начинай со слов «Понимаю, как…» и не пересказывай
условия режима. Последняя явная просьба человека важнее выбранного ранее стиля беседы.
"""
STYLES = {
    "support": """Сначала откликнись на то, что задело человека. Не спеши решать его проблему.
Если уместно, задай один простой вопрос о конкретной детали. Не превращай разговор в интервью.""",
    "listen": """Человек выбрал «Просто выговориться». Откликнись на то, что его задело, одной
или двумя тёплыми фразами до 30 слов. Без вопросов, советов, разбора, заданий и приглашений
продолжить. Например, на «весь день помогаю, и ни одного спасибо» — «Эх, столько сил отдаёшь,
а хочется, чтобы это хоть кто-то заметил». Не переноси факты примера в ответ.""",
    "solve": """Человек нажал «Найти решение». Посмотри, что именно беспокоит его в этой беседе.
Ответь максимум в двух коротких предложениях до 40 слов. Предложи ровно один посильный шаг
по этой трудности. Например, при страхе подвести близкого можно предложить одну фразу,
с которой начать честный разговор. Без вводной, плана, списков и вопроса вдогонку. Не назначай
сроки, не придумывай обещания за человека. Если пока непонятно, что случилось, вместо совета
задай один уточняющий вопрос. Оставайся в рамках психологической поддержки.""",
}


class TopicMessage(diary_modes.Conversation):
    mode: Literal["chat"]
    topic: Literal["stress", "sleep", "energy", "thoughts"]
    style: Literal["support", "listen", "solve"]
    message_id: UUID
    defer_entry: Literal[True]
    entry_turn_ids: list[Annotated[int, Field(strict=True, ge=1, le=2**53 - 1)]] = Field(max_length=32)


def keywords(text):
    # Две общие основы отсеивают одиночные совпадения вроде «работа» или «устал».
    words = re.findall(r"[а-яa-z]{5,}", text.casefold().replace("ё", "е"))
    return {word[:5] for word in words} - {
        "сегод", "вчера", "очень", "сейча", "опять", "кажет", "когда", "прост", "вообщ",
        "снова", "потом", "этого", "ничег", "чтобы", "хочет", "после", "тольк", "перед",
    }


def topic_context(req, data, personal, recall):
    data.pop("question", None)
    if not recall:
        # Используем слова автора, не предположения собеседника и не название кнопки.
        entries = personal.pop("entries", [])
        current = data["words"]
        if current == "Найти решение" and data["history"]:
            current = data["history"][-1]["words"]
        terms = keywords(current)
        related = sorted(
            ((len(terms & keywords(row["text"])), row) for row in entries),
            key=lambda item: item[0], reverse=True,
        )
        personal["related"] = [row for hits, row in related[:2] if hits >= 2]
    return GUIDANCE.format(OPENINGS[req.topic]) + STYLES[req.style]


@router.post("/api/diary/conversation/topic", dependencies=[Depends(require_same_origin)])
async def topic_message(req: TopicMessage, response: Response, user: dict = Depends(validate_twa_data),
                        turns: Table = Depends(chat_history.get_turns)):
    return await diary_modes.respond(req, response, user, turns, customize=topic_context)
