"""Подбираем материалы недели из текущего тестового профиля, без текста из запроса."""

import asyncio
import hashlib
import json
import logging
import os
import re
from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy import select

from backend.analysis_results import load_analysis_test_results
from backend.api.common import run_in_background
from backend.database import async_session
from backend.database.models import DiaryEntry
from backend.diary_journey import report_notes
from backend.redis_db import async_redis
from deploy.testing.campfire import CampRequest


class EmberRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    today: date
    enabled: StrictBool = True  # Старые вкладки ещё могут прислать явное отключение.


_sensitive = re.compile(
    r"суицид|самоубий|самоповреж|селфхарм|умереть|\bубить\b|убью|насили|избиен|избил|"
    r"б[ьъ][её]т меня|меня бьют|не хоч(?:у|ется) жить|покончить с собой|вскрыть вены|вред себе|себе вред", re.I,
)
_contacts = re.compile(r"https?://\S+|\S*@[\w.-]+|(?<!\d)(?:\+?\d[ ()\-]*){9,}(?!\d)", re.I)


def _clean(text, limit):
    text = _contacts.sub("…", text).strip()
    if _sensitive.search(text):
        return ""
    if len(text) > limit:
        # У длинной записи оставляем и начало эпизода, и итог с дополнениями.
        text = text[:limit // 2] + " … " + text[-limit // 2:]
    return text if sum(c.isalpha() for c in text) >= 5 else ""


def materials(entries, tests):
    notes, results = [], []
    for entry in entries:
        if (entry.portrait_match_score or 0) < 0:
            continue
        # Не используем догадки из ответа дневника и ещё не выполненные задания.
        journal = entry.journey or {}
        experience = report_notes({k: journal.get(k) for k in ("note", "step", "outcome")})
        text = "\n".join(filter(None, (entry.event, entry.reaction, entry.addition, experience)))
        text = _clean(text, 1200)
        if text:
            notes.append({"id": entry.id, "date": entry.date.isoformat(), "text": text})
    for test in tests:
        text = _clean(re.sub(r"^Баллы:\s*-?\d+\s*", "", test.text), 400)
        if text:
            results.append({"id": test.test_id, "name": test.name[:100], "text": text})
    return {"entries": notes[:20], "tests": results[:40]}


async def load_week(user_id: int, today: date):
    # Не держим соединение с базой в ожидании ответа ИИ.
    async with async_session() as session:
        entries = (await session.execute(
            select(DiaryEntry).where(
                DiaryEntry.user_id == user_id,
                DiaryEntry.date.between(today - timedelta(days=6), today),
            ).order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc()).limit(20)
        )).scalars().all()
        tests = await load_analysis_test_results(session, user_id, require_all_categories=False) if entries else []
        return materials(entries, tests)


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


async def _request(data, path):
    secret = os.environ.get("EMBER_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503)
    try:
        async with asyncio.timeout(53), httpx.AsyncClient(timeout=52, trust_env=False) as client:
            response = await client.post(
                "http://test-ember:8001/" + path, json=data,
                headers={"Authorization": f"Bearer {secret}"},
            )
            response.raise_for_status()
            payload = response.json()
            return payload["cards"] if path == "links" else payload
    except (TimeoutError, httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(503) from None


async def request_cards(data):
    return await _request(data, "links")


async def reserve(user_id, bucket="ember"):
    # Только промахи кэша. В Redis не сохраняем ни события, ни текст анализа.
    key = f"{bucket}:budget:{user_id}:{datetime.now(timezone.utc).date()}"
    async with async_redis.pipeline() as pipe:
        count, _ = await pipe.incr(key).expire(key, 86400).execute()
    if count > 24:
        raise HTTPException(429)


async def fireside(user_id: int, request: CampRequest):
    def clean(words, limit):
        return "" if _sensitive.search(words) else _contacts.sub("…", words).strip()[:limit]

    words = clean(request.words, 4000)
    if not words or not any(c.isalpha() for c in words):
        raise HTTPException(422, "Можно оставить эту мысль в личном черновике без ответа ИИ.")
    if abs((request.today - datetime.now(timezone.utc).date()).days) > 1:
        raise HTTPException(422, "Проверь дату на устройстве.")
    history = [
        {"words": message, "reply": clean(turn.reply, 420)}
        for turn in request.history if (message := clean(turn.words, 1000))
    ]
    await reserve(user_id, "campfire")
    week = []
    if request.include_week:
        async with async_session() as session:
            entries = (await session.execute(
                select(DiaryEntry).where(
                    DiaryEntry.user_id == user_id,
                    DiaryEntry.date.between(request.today - timedelta(days=7), request.today - timedelta(days=1)),
                ).order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc()).limit(7)
            )).scalars().all()
        week = [e["text"][:500] for e in materials(entries, [])["entries"]]
    return await _request({"words": words, "history": history, "week": week}, "campfire")


# У тестового API один процесс и фиксированное число тестеров. Не больше одного
# ответа на человека в памяти. Смена данных или отключение аннулирует ответ.
_cache: dict[int, tuple[str, list]] = {}
_locks: dict[int, asyncio.Lock] = {}
_generation: dict[int, int] = {}
_pending: dict[int, date] = {}
_workers: set[int] = set()
_cooldown: dict[int, tuple[str, float]] = {}


def schedule(user_id: int, local_day: str | None):
    # Дата приходит только от новой версии стенда. У старых вкладок остаётся
    # прежнее поведение. Не запускаем обход всех профилей по расписанию.
    if not local_day:
        return
    try:
        today = date.fromisoformat(local_day)
    except ValueError:
        return
    if abs((today - datetime.now(timezone.utc).date()).days) > 1:
        return
    _pending[user_id] = today
    if user_id not in _workers:
        _workers.add(user_id)
        run_in_background(_refresh(user_id))


async def _refresh(user_id: int):
    # Сохранение и обновление профиля часто приходят вместе. Правки во время
    # генерации оставляют одну заявку на проверку самого свежего состояния.
    try:
        while user_id in _pending:
            await asyncio.sleep(0.4)
            today = _pending.pop(user_id, None)
            if today:
                try:
                    await analyze(user_id, EmberRequest(today=today))
                except HTTPException:
                    # Лимит, изменение источников или недоступный ИИ не мешают записи.
                    pass
                except Exception as exc:
                    logging.getLogger(__name__).warning("Ember refresh failed (%s)", type(exc).__name__)
    finally:
        _workers.discard(user_id)


def forget(user_id):
    _generation[user_id] = _generation.get(user_id, 0) + 1
    _cache.pop(user_id, None)
    _pending.pop(user_id, None)
    _cooldown.pop(user_id, None)


async def analyze(user_id: int, request: EmberRequest):
    if not request.enabled:
        forget(user_id)
        return {"status": "disabled", "cards": []}
    if abs((request.today - datetime.now(timezone.utc).date()).days) > 1:
        raise HTTPException(422, "Проверь дату на устройстве.")
    generation = _generation.get(user_id, 0)
    async with _locks.setdefault(user_id, asyncio.Lock()):
        data = await load_week(user_id, request.today)
        if generation != _generation.get(user_id, 0):
            raise HTTPException(409)
        key = fingerprint(data)
        cached = _cache.get(user_id)
        if cached and cached[0] == key:
            return {"status": "ready", "cards": cached[1]}
        _cache.pop(user_id, None)
        if not data["entries"] or len(data["entries"]) + len(data["tests"]) < 2:
            return {"status": "insufficient", "cards": []}
        # Отказ провайдера не должен порождать повторный вызов из параллельной
        # проверки карточек в интерфейсе. Изменённые материалы можно разбирать сразу.
        loop = asyncio.get_running_loop()
        failed = _cooldown.get(user_id)
        if failed and failed[0] == key and loop.time() < failed[1]:
            raise HTTPException(503)
        _cooldown.pop(user_id, None)
        await reserve(user_id)
        if generation != _generation.get(user_id, 0):
            raise HTTPException(409)
        try:
            cards = await request_cards(data)
        except HTTPException as exc:
            if exc.status_code == 503 and generation == _generation.get(user_id, 0):
                _cooldown[user_id] = key, loop.time() + 15
            raise
        # Запись могли дополнить или удалить, пока шёл анализ.
        if key != fingerprint(await load_week(user_id, request.today)) or generation != _generation.get(user_id, 0):
            raise HTTPException(409)
        result = [
            {**card, "id": f"ai-{key[:16]}-{i}"}
            for i, card in enumerate(cards)
        ]
        _cache[user_id] = key, result
        loop.call_later(6 * 3600, _expire, user_id, key)
        return {"status": "ready", "cards": result}


def _expire(user_id, key):
    if _cache.get(user_id, (None,))[0] == key:
        _cache.pop(user_id, None)
