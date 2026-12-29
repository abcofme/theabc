import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

from deploy.testing import ember


class EmberTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.day = datetime.now(timezone.utc).date()
        self.req = ember.EmberRequest(today=self.day, enabled=True)
        self.data = {
            "entries": [{"id": 12, "date": self.day.isoformat(), "text": "Я напевал, пока ждал."}],
            "tests": [{"id": 3, "name": "Тест", "text": "Музыка помогает ждать"}],
        }
        self.load = self.enterContext(patch.object(ember, "load_week", return_value=self.data))
        self.generate = self.enterContext(patch.object(ember, "request_cards", return_value=[{"entryIds": [12]}]))
        self.budget = self.enterContext(patch.object(ember, "reserve"))
        for name in ("_locks", "_cache", "_generation"):
            self.enterContext(patch.object(ember, name, {}))

    async def test_no_consent_no_call_and_no_arbitrary_inputs(self):
        with self.assertRaises(ValidationError):
            ember.EmberRequest(today=self.day, enabled=True, user_id=-2, entries=[])
        with self.assertRaises(ValidationError):
            ember.EmberRequest(today=self.day, enabled="true")
        await ember.analyze(-2, ember.EmberRequest(today=self.day, enabled=False))
        with self.assertRaises(HTTPException):
            await ember.analyze(-2, ember.EmberRequest(today=self.day - timedelta(days=10), enabled=True))
        self.load.assert_not_called()
        self.generate.assert_not_called()

    async def test_sources_and_contacts(self):
        def entry(text, score=None):
            return SimpleNamespace(
                id=111, event=text, date=self.day, reaction="", addition="", portrait_match_score=score,
                journey={"step": "Сделай паузу", "check": "Что получилось?"},
            )
        data = ember.materials([
            entry("Позвонить +7 900 000 00 01 и написать info@example.com"),
            entry("Нужна поддержка", -1), entry("Не хочу жить"), entry("..."),
        ], [SimpleNamespace(test_id=3, name="Тест", text="Баллы: 12")])
        self.assertEqual(len(data["entries"]), 1)
        self.assertFalse(data["tests"])
        text = data["entries"][0]["text"]
        for item in ("900", "example", "Сделай"):
            self.assertNotIn(item, text)

    async def test_only_one_source_no_paid_generation(self):
        for key in ("tests", "entries"):
            self.load.return_value = {**self.data, key: []}
            result = await ember.analyze(-2, self.req)
            self.assertEqual(result["status"], "insufficient")
        self.budget.assert_not_called()
        self.generate.assert_not_called()

    async def test_deduplication_user_scope_and_edit(self):
        one, two = await asyncio.gather(ember.analyze(-2, self.req), ember.analyze(-2, self.req))
        self.assertEqual(one, two)
        self.generate.assert_awaited_once()
        self.budget.assert_awaited_once_with(-2)
        await ember.analyze(-3, self.req)
        self.assertEqual(self.generate.await_count, 2)
        self.data["tests"][0]["text"] = "Новый результат"
        changed = await ember.analyze(-2, self.req)
        self.assertNotEqual(one["cards"][0]["id"], changed["cards"][0]["id"])
        self.assertEqual(self.generate.await_count, 3)

    async def test_discard_answer_if_changed_during_generation(self):
        self.load.side_effect = [self.data, {**self.data, "entries": []}]
        with self.assertRaises(HTTPException) as ctx:
            await ember.analyze(-2, self.req)
        self.assertEqual(ctx.exception.status_code, 409)
        self.assertNotIn(-2, ember._cache)

    async def test_disable_during_generation_and_empty_result(self):
        self.generate.return_value = []
        self.assertEqual((await ember.analyze(-2, self.req))["cards"], [])
        await ember.analyze(-2, self.req)
        self.generate.assert_awaited_once()
        ember.forget(-2)
        self.generate.side_effect = lambda _: ember.forget(-2)
        with self.assertRaises(HTTPException):
            await ember.analyze(-2, self.req)
        self.assertNotIn(-2, ember._cache)
