"""Огонёк сопоставляет только материалы текущего пользователя за локальную неделю."""

import asyncio
import hashlib
import json
import logging
import re
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from weakref import WeakValueDictionary

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy import select

from backend.analysis_results import load_analysis_test_results
from backend.api.ai_jobs import has_active_ai_job
from backend.api.common import run_in_background
from backend.database import async_session
from backend.database.models import DiaryEntry
from backend.diary_journey import report_notes
from backend.redis_db import async_redis


class EmberRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    today: date
    enabled: StrictBool = True  # Старые вкладки ещё могут прислать явное отключение.


_sensitive = re.compile(
    r"суицид|самоубий|самоповреж|селфхарм|умереть|\bубить\b|убью|насили|избиен|избил|"
    r"б[ьъ][её]т меня|меня бьют|не хоч(?:у|ется) жить|покончить с собой|вскрыть вены|вред себе|себе вред", re.I,
)
_contacts = re.compile(r"https?://\S+|(?<!\S)\S*@[\w.-]+|(?<!\d)(?:\+?\d[ ()\-]*){9,}(?!\d)", re.I)


def _clean(text, limit):
    text = _contacts.sub("…", text).strip()
    if _sensitive.search(text):
        return ""
    if len(text) > limit:
        # У длинной записи оставляем и начало эпизода, и итог с дополнениями.
        text = text[:limit // 2] + " … " + text[-limit // 2:]
    return text if sum(c.isalpha() for c in text) >= 5 else ""


def materials(entries, tests, *, include_unanswered=False):
    notes, results = [], []
    for entry in entries:
        if (entry.portrait_match_score or 0) < 0 or (entry.portrait_match_score is None and not include_unanswered):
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


async def load_week(user_id: int, today: date, *, include_unanswered=False):
    # Не держим соединение с базой в ожидании ответа ИИ.
    async with async_session() as session:
        query = select(DiaryEntry).where(
            DiaryEntry.user_id == user_id,
            DiaryEntry.date.between(today - timedelta(days=6), today),
        )
        # Поиск входит в уже оплаченный разбор. Записи без ответа, отказы и
        # незавершённые разборы отсекаем до чтения текста, включая проверку кэша.
        if not include_unanswered:
            query = query.where(DiaryEntry.portrait_match_score >= 0)
        entries = (await session.execute(
            query.order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc()).limit(20)
        )).scalars().all()
        tests = await load_analysis_test_results(session, user_id, require_all_categories=False) if entries else []
        return materials(entries, tests, include_unanswered=include_unanswered)


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


async def reserve(user_id, bucket="ember"):
    # Только промахи кэша. В Redis не сохраняем ни события, ни текст анализа.
    key = f"{bucket}:budget:{user_id}:{datetime.now(timezone.utc).date()}"
    async with async_redis.pipeline() as pipe:
        count, _ = await pipe.incr(key).expire(key, 86400).execute()
    if count > 24:
        raise HTTPException(429)


class EmberSearch:
    """Один процесс API. Карточки живут только в памяти, не пишутся в журналы и Redis."""

    MAX_PROFILES = 1024
    MAX_WORKERS = 64

    def __init__(self, request_cards, *, include_unanswered=False):
        self.request_cards = request_cards
        self.include_unanswered = include_unanswered
        self._cache = OrderedDict()
        self._locks = WeakValueDictionary()
        self._workers: set[int] = set()
        self._pending: dict[int, date] = {}
        # Несколько одновременных открытий приложения не должны занимать весь пул БД.
        self._source_slots = asyncio.Semaphore(3)
        # Независимо от платной очереди, чтобы открытый дневник не мешал запросить ответ.
        self._slots = asyncio.Semaphore(2)

    def schedule(self, user_id: int, local_day: str | None):
        if not local_day:
            return
        try:
            today = date.fromisoformat(local_day)
        except ValueError:
            return
        if abs((today - datetime.now(timezone.utc).date()).days) > 1:
            return
        if user_id in self._workers:
            self._pending[user_id] = today
        elif len(self._workers) < self.MAX_WORKERS:
            self._pending[user_id] = today
            self._workers.add(user_id)
            run_in_background(self._refresh(user_id))

    async def _refresh(self, user_id: int):
        # Сохранение и обновление профиля часто приходят вместе. Правки во время
        # генерации оставляют одну заявку на проверку самого свежего состояния.
        try:
            while user_id in self._pending:
                await asyncio.sleep(0.4)
                # Обычный разбор также асинхронный. Его результат должен сначала
                # сохраниться, даже если человек уже закрыл приложение.
                if not self.include_unanswered:
                    for _ in range(130):
                        if user_id not in self._pending or not has_active_ai_job(user_id):
                            break
                        await asyncio.sleep(1)
                today = self._pending.pop(user_id, None)
                if today:
                    try:
                        await self.analyze(user_id, EmberRequest(today=today))
                    except HTTPException:
                        # Лимит, изменение источников или недоступный ИИ не мешают записи.
                        pass
                    except Exception as exc:
                        logging.getLogger(__name__).warning("Ember refresh failed (%s)", type(exc).__name__)
        finally:
            self._workers.discard(user_id)

    def _discard(self, user_id):
        previous = self._cache.pop(user_id, None)
        if previous:
            previous[2].cancel()

    def forget(self, user_id):
        self._locks.pop(user_id, None)
        self._pending.pop(user_id, None)
        self._discard(user_id)

    def _remember(self, user_id, key, cards):
        self._discard(user_id)
        if len(self._cache) >= self.MAX_PROFILES:
            self._discard(next(iter(self._cache)))
        # None — недолгая пауза после сбоя провайдера. [] — полноценный ответ.
        ttl = 15 if cards is None else 6 * 3600
        expires = asyncio.get_running_loop().call_later(ttl, self._discard, user_id)
        self._cache[user_id] = (key, cards, expires)

    async def analyze(self, user_id: int, request: EmberRequest):
        if not request.enabled:
            self.forget(user_id)
            return {"status": "disabled", "cards": []}
        if abs((request.today - datetime.now(timezone.utc).date()).days) > 1:
            raise HTTPException(422, "Проверь дату на устройстве.")

        lock = self._locks.setdefault(user_id, asyncio.Lock())

        async def sources():
            async with self._source_slots:
                data = await load_week(user_id, request.today, include_unanswered=self.include_unanswered)
            if self._locks.get(user_id) is not lock:
                raise HTTPException(409)
            return data

        async with lock:
            data = await sources()
            key = fingerprint(data)
            cached = self._cache.get(user_id)
            if cached and cached[0] == key:
                if cached[1] is None:
                    raise HTTPException(503)
                return {"status": "ready", "cards": cached[1]}
            self._discard(user_id)
            if not data["entries"] or len(data["entries"]) + len(data["tests"]) < 2:
                return {"status": "insufficient", "cards": []}
            if self._slots.locked():
                raise HTTPException(503)
            async with self._slots:
                await reserve(user_id)
                if self._locks.get(user_id) is not lock:
                    raise HTTPException(409)
                try:
                    cards = await self.request_cards(data)
                except HTTPException as exc:
                    if exc.status_code == 503 and self._locks.get(user_id) is lock:
                        self._remember(user_id, key, None)
                    raise

            # Запись могли дополнить или удалить, пока шёл анализ.
            if key != fingerprint(await sources()):
                raise HTTPException(409)
            result = [{**card, "id": f"ai-{key[:16]}-{i}"} for i, card in enumerate(cards)]
            self._remember(user_id, key, result)
            return {"status": "ready", "cards": result}
