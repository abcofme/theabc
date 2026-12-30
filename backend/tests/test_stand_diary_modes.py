"""На полигоне подготовка черновика не создаёт запись и не требует теста."""
import unittest
from datetime import date
from unittest.mock import patch

import httpx
from fastapi import FastAPI, HTTPException

from deploy.testing import diary_modes as modes


class DiaryConversationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        app = FastAPI()
        app.include_router(modes.router)
        app.dependency_overrides[modes.validate_twa_data] = lambda: {"id": -13}
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://example.org",
            headers={"origin": "https://example.org", "x-abc-csrf": "1"},
        )
        self.addAsyncCleanup(self.client.aclose)
        self.enterContext(patch.object(modes.guests, "limit"))
        self.reserve = self.enterContext(patch.object(modes, "reserve"))
        self.memory = self.enterContext(patch.object(modes, "memory", return_value={"entries": [], "tests": []}))
        self.result = {"reply": "Что запомнилось?", "summary": "Я у моря."}
        self.answer = self.enterContext(patch.object(modes, "generate", return_value=self.result))
        self.path = "/api/diary/conversation"
        self.data = {"day": "2026-12-30", "words": "Я у моря.", "mode": "chat"}

    async def test_standalone_chat_no_profile_history_by_default(self):
        response = await self.client.post(self.path, json=self.data)
        self.assertEqual(response.json(), self.result)
        self.assertIn("no-store", response.headers["cache-control"])
        self.memory.assert_not_awaited()
        self.reserve.assert_awaited_once_with(-13, "diary-chat")
        self.assertNotIn("memory", self.answer.await_args.args[1])
        self.assertEqual(self.answer.await_args.args[0].mode, "chat")

    async def test_interview_has_own_context_and_edited_draft(self):
        data = {**self.data, "mode": "interview", "draft": "Мне спокойно на берегу.",
                "history": [{"words": "Море и https://example.net", "reply": self.result["reply"]}],
                "words": "Волны", "remember": True}
        response = await self.client.post(self.path, json=data)
        self.assertEqual(response.status_code, 200)
        self.memory.assert_awaited_once_with(-13, date(2026, 12, 30))
        req, payload = self.answer.await_args.args
        self.assertEqual(req.mode, "interview")
        self.assertEqual(payload["draft"], data["draft"])
        self.assertEqual(payload["history"][0]["words"], "Море и …")
        self.assertEqual(payload["memory"], self.memory.return_value)

    async def test_no_injected_profile_or_note_mode_or_cross_origin(self):
        for bad in [{"mode": "note"}, {"user_id": 25}, {"words": " "}, {"words": "а" * 6001},
                    {"remember": "true"}, {"history": [{"words": "a", "reply": "b"}] * 9}]:
            self.assertEqual((await self.client.post(self.path, json={**self.data, **bad})).status_code, 422)
        for headers in [{"origin": "https://other.example.org"}, {"x-abc-csrf": ""}]:
            self.assertEqual((await self.client.post(self.path, json=self.data, headers=headers)).status_code, 403)
        self.answer.assert_not_awaited()
        self.memory.assert_not_awaited()

    async def test_failed_attempt_does_not_block_retry(self):
        self.answer.side_effect = [HTTPException(503), self.result]
        self.assertEqual((await self.client.post(self.path, json=self.data)).status_code, 503)
        self.assertEqual((await self.client.post(self.path, json=self.data)).json(), self.result)

    def test_interview_returns_one_question(self):
        text = '{"reply":"Какая погода? И где?","summary":"Люблю лето."}'
        self.assertEqual(modes.parse_reply(text, "interview")["reply"], "Какая погода?")
        self.assertEqual(modes.parse_reply(text, "chat")["reply"], "Какая погода? И где?")
        for raw in ["", "[]", "{}", '{"reply":"Понятно","summary":"Да"}', '{"reply":"Что?","summary":null}']:
            with self.assertRaises(ValueError):
                modes.parse_reply(raw, "interview")
