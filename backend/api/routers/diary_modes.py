"""Диалог с дневником. Сохранение записи остаётся отдельным действием."""
import asyncio
import json
import re
from dataclasses import replace
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import Table, select

from backend import diary_support as support
from backend.analysis_results import load_analysis_test_results
from backend.api.ai_jobs import check_prompt_size
from backend.api.common import AI_MODEL, ai_endpoint
from backend.api.routers import chat_history
from backend.api.routers.guide import test_wording
from backend.api.security import require_same_origin, validate_twa_data
from backend.database import async_session
from backend.database.models import DiaryEntry
from backend.ember import _clean, _sensitive, materials, reserve

router = APIRouter()
completion_slots = asyncio.Semaphore(8)


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    words: str = Field(min_length=1, max_length=6000)
    reply: str = Field(min_length=1, max_length=1600)


class Conversation(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    # Старые вкладки ещё присылают interview и remember. Диалог для всех один.
    mode: Literal["chat", "interview"]
    day: date
    words: str = Field(min_length=1, max_length=6000)
    history: list[Turn] = Field(default_factory=list, max_length=8)
    # Пустой список начинает новую запись, None оставлен для уже открытых старых вкладок.
    entry_turn_ids: list[Annotated[int, Field(strict=True, ge=1, le=2**53 - 1)]] | None = Field(default=None, max_length=32)
    draft: str = Field(default="", max_length=24000)
    question: str = Field(default="", max_length=600)
    remember: StrictBool = True
    message_id: UUID | None = None
    defer_entry: StrictBool = False


class EntrySource(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    words: list[str] = Field(min_length=1, max_length=128)
    draft: str = Field(default="", max_length=24000)


async def memory(user_id: int, day: date, *, include_entries=True, include_test_ids=False):
    # Не держим соединение с БД во время генерации. Результаты тестов
    # пригодятся и в первом разговоре, когда записей ещё нет.
    async with async_session() as db:
        records = []
        if include_entries:
            records = (await db.scalars(select(DiaryEntry).where(
                DiaryEntry.user_id == user_id, DiaryEntry.date <= day,
            ).order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc()).limit(20))).all()
        tests = await load_analysis_test_results(db, user_id, require_all_categories=False)
        # Берём ту же интерпретацию, что видит человек в результате теста.
        # Совет под результатом не описывает действия самого пользователя.
        readings = [replace(test, text=test_wording(test.text).partition("**Что попробовать**")[0])
                    for test in tests]
        data = materials(records, readings, include_unanswered=True)
        if include_test_ids:
            by_id = {test.test_id: test for test in readings}
            for row in data["tests"]:
                test = by_id[row["id"]]
                row["progress_id"] = test.progress_id
                row["reading"] = _clean(re.sub(r"^Баллы:\s*-?\d+\s*", "", test.text), 2400)
    return {
        "entries": [{"date": row["date"], "text": text} for row in data["entries"]
                    if (text := support.personal(row["text"]))],
        "tests": data["tests"] if include_test_ids else [
            {"name": row["name"], "text": row["text"]} for row in data["tests"]
        ],
    }


def context(stored, local, *, budget=48000):
    # Не удваиваем пары, уже присутствующие в ленте. Вкладка также может
    # содержать интервью или последние слова из предыдущей версии приложения.
    recent = [(turn.words, turn.reply) for turn in stored]
    tail = [(turn.words, turn.reply) for turn in local]
    if recent:
        last = next((i for i in range(len(tail) - 1, -1, -1) if tail[i] in recent), -1)
        tail = tail[last + 1:]
    result = []
    remaining = budget
    for words, reply in reversed((recent + tail)[-32:]):
        if _sensitive.search(words):
            continue
        words = support.personal(words) or support.SHARED_CODE
        reply = support.clean(reply)
        if not reply or support.technical(reply):
            reply = "[Прежний ответ пропущен.]"
        remaining -= len(words) + len(reply)
        if remaining < 0:
            break
        result.append({"words": words, "reply": reply})
    return list(reversed(result))


def decode(text):
    if not isinstance(text, str) or len(text) > 12000:
        raise ValueError
    fence = re.fullmatch(r"\s*```(?:json)?(.*)```\s*", text, re.S | re.I)
    data = json.loads(fence[1] if fence else text)
    if not isinstance(data, dict):
        raise ValueError
    return data


def parse_reply(text, separate=False, *, select_test=None):
    data = decode(text)
    reply = data.get("reply")
    if not isinstance(reply, str) or not reply.strip() or len(reply) > 1600:
        raise ValueError
    result = {"reply": support.reply_or_boundary(reply.strip())}
    if select_test and result["reply"] == reply.strip():
        if card := select_test(data.get("source"), data.get("offer")):
            result["test"] = card
    if not separate:
        result["summary"] = support.check_story(data.get("summary"))
    return result


class InterruptedReply(HTTPException):
    def __init__(self):
        super().__init__(503, "Не получилось ответить. Попробуй ещё раз или сохрани свои слова.")


async def completion(messages, tokens):
    url, token = ai_endpoint()
    # В основной версии используется агент приложения, на полигоне только его внутренний шлюз.
    if not url or not token or not (url.startswith("https://") or url == "http://test-ember:8001/v1/chat/completions"):
        raise HTTPException(503, "Дневник пока не может ответить.")
    check_prompt_size(*(message["content"] for message in messages))
    if completion_slots.locked():
        raise HTTPException(503, "Дневник занят. Попробуй чуть позже.")
    payload = {"model": AI_MODEL, "max_tokens": tokens, "messages": messages}
    try:
        async with completion_slots, asyncio.timeout(55), httpx.AsyncClient(timeout=52, trust_env=False) as client:
            response = await client.post(url, json=payload, headers={"Authorization": f"Bearer {token}"})
            response.raise_for_status()
            choice = response.json()["choices"][0]
        if choice.get("finish_reason") in ("length", "max_tokens"):
            raise InterruptedReply()
        if choice.get("finish_reason") not in (None, "stop", "end_turn"):
            raise ValueError
        return choice["message"]["content"]
    except (TimeoutError, httpx.HTTPError, ValueError, KeyError, TypeError, IndexError, AttributeError, RecursionError) as error:
        if isinstance(error, httpx.TransportError) or (
            isinstance(error, httpx.HTTPStatusError) and error.response.status_code in (404, 502, 503, 504)
        ):
            raise InterruptedReply() from None
        raise HTTPException(503, "Не получилось ответить. Попробуй ещё раз или сохрани свои слова.") from None


async def generate(req: Conversation, data: dict, *, instructions="", select_test=None):
    separate = req.defer_entry
    messages = support.messages(data, separate, test_links=select_test is not None)
    if instructions:
        messages[0]["content"] += "\n" + instructions
    if select_test:
        # На полигоне ответ со ссылкой на результат иногда обрывается. Повторяем
        # только генерацию, в пределах того же запроса, лимита и пары реплик.
        try:
            async with asyncio.timeout(55):
                try:
                    raw = await completion(messages, 1600)
                except InterruptedReply:
                    if completion_slots.locked():
                        raise
                    await asyncio.sleep(0.35)
                    raw = await completion(messages, 2200)
        except TimeoutError:
            raise HTTPException(503, "Дневник не успел ответить. Попробуй ещё раз.") from None
    else:
        raw = await completion(messages, 850 if separate else 1500)
    try:
        return parse_reply(raw, separate, select_test=select_test)
    except (ValueError, RecursionError):
        raise HTTPException(503, "Дневник не смог ответить. Попробуй ещё раз.") from None


@router.post("/api/diary/conversation/entry", dependencies=[Depends(require_same_origin)])
async def entry(req: EntrySource, response: Response, user: dict = Depends(validate_twa_data)):
    response.headers["Cache-Control"] = "private, no-store"
    if any(len(part) > 6000 for part in req.words) or sum(map(len, req.words)) > 80000:
        raise HTTPException(422, "В этой беседе слишком много текста для одной записи.")
    if any(_sensitive.search(part) for part in [req.draft, *req.words]):
        raise HTTPException(422, "Можно написать об этом самостоятельно в дневнике.")
    words = [text for part in req.words if (text := support.personal(part))]
    draft = support.personal(req.draft)
    if not words:
        return {"summary": draft}
    await reserve(user["id"], "chat-entry")
    source = json.dumps({"draft": draft, "words": words}, ensure_ascii=False)
    if len(source) > 110000:
        raise HTTPException(422, "Слишком длинная беседа для одной записи.")
    # Ни ответы ассистента, ни старые записи и тесты не являются словами автора.
    raw = await completion([{"role": "system", "content": support.ENTRY},
                            {"role": "user", "content": source}], 1400)
    try:
        return {"summary": support.check_story(decode(raw).get("summary"))}
    except (ValueError, RecursionError):
        raise HTTPException(503, "Не получилось описать ситуацию. Попробуй ещё раз.") from None


@router.post("/api/diary/conversation", dependencies=[Depends(require_same_origin)])
async def converse(req: Conversation, response: Response, user: dict = Depends(validate_twa_data),
                   turns: Table = Depends(chat_history.get_turns)):
    return await respond(req, response, user, turns)


async def respond(req, response, user, turns, *, customize=None):
    """Общая отправка и восстановление сообщения. Правила беседы задаёт серверный маршрут."""
    response.headers["Cache-Control"] = "private, no-store"
    uid = user["id"]
    if uid in chat_history.busy:
        raise HTTPException(409, "Дневник ещё отвечает на предыдущее сообщение.")
    if _sensitive.search(req.words):
        raise HTTPException(422, "Эту тему лучше обсудить с человеком, которому доверяешь. Можно сохранить запись без ИИ.")
    words = support.clean(req.words)
    if not words.replace("…", "").strip():
        raise HTTPException(422, "Напиши пару слов без ссылок и контактов.")
    chat_history.busy.add(uid)
    try:
        sent = chat_history.now_ms()
        # Старые вкладки без идентификатора сообщения не пополняют историю.
        persist = req.message_id is not None
        if persist:
            previous = await chat_history.previous(turns, uid, req.message_id, req.words)
            if previous:
                # Ответ потерялся по пути в браузер. Не списываем второй запрос,
                # восстанавливаем черновик из слов автора без хранения его копии.
                if req.defer_entry:
                    return {"reply": previous["reply"], "turn": previous}
                draft = "\n\n".join(filter(None, (req.draft, req.words)))
                return {"reply": previous["reply"], "turn": previous, "summary": draft}
        await reserve(uid, "diary-chat")
        ids = req.entry_turn_ids
        stored = await chat_history.recent(turns, uid, ids=ids) if persist else []
        data = {
            "words": support.personal(words) or support.SHARED_CODE,
            "question": support.personal(req.question),
            "draft": support.personal(req.draft),
            "history": context(stored, req.history),
        }
        # У старых вкладок ещё нет границы между записями. В новых история
        # профиля доступна по просьбе, отдельно от реплик текущей записи.
        recall = ids is None or support.recall_requested(words)
        personal = (await memory(uid, req.day, include_test_ids=True) if customize
                    else await memory(uid, req.day, include_entries=recall))
        if recall and ids is not None and persist:
            past = await chat_history.recent(turns, uid, exclude=ids)
            personal = {**personal, "past": context(past, [], budget=12000)}
        options = customize(req, data, personal, recall) if customize else {}
        if any(personal.values()):
            data["memory"] = personal
        result = await generate(req, data, **options)
        if persist:
            turn = await chat_history.append(turns, uid, req.message_id, req.words, result["reply"], sent)
            return {**result, "turn": turn}
        return result
    finally:
        chat_history.busy.discard(uid)
