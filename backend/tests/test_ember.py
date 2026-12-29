import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from pydantic import ValidationError

from backend import ember


class EmberTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.day = datetime.now(timezone.utc).date()
        self.req = ember.EmberRequest(today=self.day, enabled=True)
        self.data = {
            "entries": [{"id": 12, "date": self.day.isoformat(), "text": "Я напевал, пока ждал."}],
            "tests": [{"id": 3, "name": "Тест", "text": "Музыка помогает ждать"}],
        }
        self.load = self.enterContext(patch.object(ember, "load_week", return_value=self.data))
        self.generate = AsyncMock(return_value=[{"entryIds": [12]}])
        self.search = ember.EmberSearch(self.generate)
        self.budget = self.enterContext(patch.object(ember, "reserve"))
        self.jobs = []
        self.enterContext(patch.object(ember, "run_in_background", self.start_job))

    def start_job(self, coro):
        task = asyncio.create_task(coro)
        self.jobs.append(task)
        return task

    async def test_legacy_disable_and_no_arbitrary_inputs(self):
        with self.assertRaises(ValidationError):
            ember.EmberRequest(today=self.day, enabled=True, user_id=-2, entries=[])
        with self.assertRaises(ValidationError):
            ember.EmberRequest(today=self.day, enabled="true")
        await self.search.analyze(-2, ember.EmberRequest(today=self.day, enabled=False))
        with self.assertRaises(HTTPException):
            await self.search.analyze(-2, ember.EmberRequest(today=self.day - timedelta(days=10), enabled=True))
        self.load.assert_not_called()
        self.generate.assert_not_called()

    async def test_background_on_change_without_open_diary(self):
        for _ in range(3):
            self.search.schedule(-2, self.day.isoformat())
        self.assertEqual(len(self.jobs), 1)
        self.generate.assert_not_called()
        await self.jobs[0]
        self.generate.assert_awaited_once()
        self.assertIn(-2, self.search._cache)
        result = await self.search.analyze(-2, ember.EmberRequest(today=self.day))
        self.assertEqual(result["status"], "ready")
        self.budget.assert_awaited_once_with(-2)
        self.assertFalse(self.search._workers)

    async def test_missing_invalid_or_cancelled_day_does_not_generate(self):
        for day in (None, "invalid", (self.day + timedelta(days=2)).isoformat()):
            self.search.schedule(-2, day)
        self.assertFalse(self.jobs)
        self.search.schedule(-2, self.day.isoformat())
        self.search.forget(-2)
        await self.jobs[0]
        self.load.assert_not_called()

    async def test_edit_while_background_job_running_rechecks_latest_sources(self):
        edited = {**self.data, "tests": [{"id": 3, "text": "Пересданный тест"}]}

        def generate(data):
            if data is self.data:
                self.load.return_value = edited
                self.search.schedule(-2, self.day.isoformat())
            return [{"title": data["tests"][0]["text"]}]

        self.generate.side_effect = generate
        self.search.schedule(-2, self.day.isoformat())
        await self.jobs[0]
        self.assertEqual(len(self.jobs), 1)
        self.assertEqual(self.generate.await_count, 2)
        result = await self.search.analyze(-2, self.req)
        self.assertEqual(result["cards"][0]["title"], "Пересданный тест")
        self.assertFalse(self.search._pending)

    async def test_failed_background_and_foreground_share_cooldown(self):
        self.generate.side_effect = HTTPException(503)
        self.search.schedule(-2, self.day.isoformat())
        await self.jobs[0]
        with self.assertRaises(HTTPException) as ctx:
            await self.search.analyze(-2, self.req)
        self.assertEqual(ctx.exception.status_code, 503)
        self.budget.assert_awaited_once_with(-2)
        self.generate.side_effect = None
        self.data["entries"][0]["text"] = "Новая запись"
        self.assertEqual((await self.search.analyze(-2, self.req))["status"], "ready")

    async def test_sources_and_contacts(self):
        def entry(text, score=None):
            return SimpleNamespace(
                id=111, event=text, date=self.day, reaction="", addition="", portrait_match_score=score,
                journey={"step": "Сделай паузу", "check": "Что получилось?"},
            )
        data = ember.materials([
            entry("Позвонить +7 900 000 00 01 и написать info@example.com", 0),
            entry("Сохранить без ответа"),
            entry("Нужна поддержка", -1), entry("Не хочу жить", 42), entry("...", 30),
        ], [SimpleNamespace(test_id=3, name="Тест", text="Баллы: 12")])
        self.assertEqual(len(data["entries"]), 1)
        self.assertFalse(data["tests"])
        text = data["entries"][0]["text"]
        for item in ("900", "example", "Сделай"):
            self.assertNotIn(item, text)

    async def test_only_one_source_no_paid_generation(self):
        for key in ("tests", "entries"):
            self.load.return_value = {**self.data, key: []}
            result = await self.search.analyze(-2, self.req)
            self.assertEqual(result["status"], "insufficient")
        self.budget.assert_not_called()
        self.generate.assert_not_called()

    async def test_deduplication_user_scope_and_edit(self):
        one, two = await asyncio.gather(self.search.analyze(-2, self.req), self.search.analyze(-2, self.req))
        self.assertEqual(one, two)
        self.generate.assert_awaited_once()
        self.budget.assert_awaited_once_with(-2)
        await self.search.analyze(-3, self.req)
        self.assertEqual(self.generate.await_count, 2)
        self.data["tests"][0]["text"] = "Новый результат"
        changed = await self.search.analyze(-2, self.req)
        self.assertNotEqual(one["cards"][0]["id"], changed["cards"][0]["id"])
        self.assertEqual(self.generate.await_count, 3)

    async def test_discard_answer_if_changed_during_generation(self):
        self.load.side_effect = [self.data, {**self.data, "entries": []}]
        with self.assertRaises(HTTPException) as ctx:
            await self.search.analyze(-2, self.req)
        self.assertEqual(ctx.exception.status_code, 409)
        self.assertNotIn(-2, self.search._cache)

    async def test_disable_during_generation_and_empty_result(self):
        self.generate.return_value = []
        self.assertEqual((await self.search.analyze(-2, self.req))["cards"], [])
        await self.search.analyze(-2, self.req)
        self.generate.assert_awaited_once()
        self.search.forget(-2)
        self.generate.side_effect = lambda _: self.search.forget(-2)
        with self.assertRaises(HTTPException):
            await self.search.analyze(-2, self.req)
        self.assertNotIn(-2, self.search._cache)

    async def test_no_debit_when_busy_and_bounded_cache(self):
        async with self.search._slots, self.search._slots:
            with self.assertRaises(HTTPException) as ctx:
                await self.search.analyze(1, self.req)
            self.assertEqual(ctx.exception.status_code, 503)
        self.budget.assert_not_awaited()
        self.generate.assert_not_awaited()
        self.search.MAX_PROFILES = 1
        await self.search.analyze(1, self.req)
        await self.search.analyze(2, self.req)
        self.assertEqual(list(self.search._cache), [2])
        await self.search.analyze(1, self.req)
        self.assertEqual(self.generate.await_count, 3)

    async def test_background_waits_for_diary_answer(self):
        with patch.object(ember, "has_active_ai_job", side_effect=[True, False]) as active, \
                patch.object(ember.asyncio, "sleep") as sleep:
            self.search.schedule(1, self.day.isoformat())
            await self.jobs[0]
        self.assertEqual(active.call_count, 2)
        sleep.assert_awaited_with(1)
        self.load.assert_awaited_with(1, self.day, include_unanswered=False)
        self.generate.assert_awaited_once()

    async def test_api_authentication_no_user_supplied_sources_or_shared_cache(self):
        from fastapi import FastAPI
        from httpx import ASGITransport, AsyncClient

        from backend.api.routers import ember as api

        app = FastAPI()
        app.include_router(api.router)
        body = {"today": self.day.isoformat()}
        with patch.object(api, "search", self.search):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="https://example.test") as client:
                self.assertEqual((await client.post("/api/ember/links", json=body)).status_code, 401)
                app.dependency_overrides[api.validate_twa_data] = lambda: {"id": 123}
                forged = await client.post("/api/ember/links", json={**body, "user_id": 321})
                self.assertEqual(forged.status_code, 422)
                self.load.assert_not_called()
                response = await client.post("/api/ember/links", json=body)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(response.json()["status"], "ready")
        self.load.assert_awaited_with(123, self.day, include_unanswered=False)

    async def test_provider_uses_local_labels_and_validates_completion(self):
        import json

        import httpx

        from backend.api.routers import ember as api

        def handle(request):
            self.assertEqual(request.headers["Authorization"], "Bearer example")
            self.assertEqual(str(request.url), "https://example.test/chat/completions")
            message = json.loads(request.content)["messages"][0]["content"]
            self.assertNotIn('"id"', message)
            self.assertIn('Я напевал', message)
            answer = {"message": {"content": "[]"}, "finish_reason": finish}
            return httpx.Response(200, json={"choices": [answer]})

        original = httpx.AsyncClient
        self.enterContext(patch.object(api, "ai_endpoint", return_value=("https://example.test/chat/completions", "example")))
        self.enterContext(patch.object(api.httpx, "AsyncClient", side_effect=lambda **kw: original(
            **kw, transport=httpx.MockTransport(handle)
        )))
        finish = "stop"
        self.assertEqual(await api.request_cards(self.data), [])
        finish = "length"
        with self.assertRaises(HTTPException) as ctx:
            await api.request_cards(self.data)
        self.assertEqual(ctx.exception.status_code, 503)
