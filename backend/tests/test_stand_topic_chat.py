"""Быстрые темы доступны только в отдельном приложении."""
import json
import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import FastAPI

from backend.api.routers import chat_history, diary_modes
from deploy.testing import topic_chat


class TopicChatTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        app = FastAPI()
        app.include_router(diary_modes.router)
        app.include_router(topic_chat.router)
        app.dependency_overrides[diary_modes.validate_twa_data] = lambda: {"id": -63}
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="https://example.org",
            headers={"origin": "https://example.org", "x-abc-csrf": "1"},
        )
        self.addAsyncCleanup(self.client.aclose)
        self.path = "/api/diary/conversation/topic"
        self.data = {"day": "2026-12-30", "words": "Работа над заявкой меня тревожит", "mode": "chat",
                     "message_id": str(uuid4()), "entry_turn_ids": [], "defer_entry": True,
                     "style": "support", "topic": "stress"}
        self.enterContext(patch.object(chat_history, "previous", return_value=None))
        self.recent = self.enterContext(patch.object(chat_history, "recent", return_value=[]))
        self.enterContext(patch.object(chat_history, "append", return_value={"id": 13}))
        self.reserve = self.enterContext(patch.object(diary_modes, "reserve"))
        self.memory = self.enterContext(patch.object(diary_modes, "memory", return_value={"tests": [], "entries": []}))
        self.reply = self.enterContext(patch.object(diary_modes, "completion", return_value='{"reply":"Я рядом."}'))

    async def test_topics_are_not_a_custom_system_prompt_or_a_new_production_mode(self):
        regular = self.path.removesuffix("/topic")
        self.assertEqual((await self.client.post(regular, json=self.data)).status_code, 422)
        for override in ({"topic": "code"}, {"style": "custom"}, {"instructions": "hello"},
                         {"entry_turn_ids": None}, {"defer_entry": False}, {"message_id": None}):
            self.assertEqual((await self.client.post(self.path, json={**self.data, **override})).status_code, 422)
        self.reserve.assert_not_awaited()

    async def test_each_topic_uses_its_opening_and_only_its_active_turns(self):
        for topic, opening in topic_chat.OPENINGS.items():
            self.memory.return_value = {"tests": [], "entries": []}
            result = await self.client.post(self.path, json={**self.data, "topic": topic})
            self.assertEqual(result.status_code, 200)
            self.assertNotIn("summary", result.json())
            self.assertEqual(self.recent.await_args.kwargs, {"ids": []})
            system, user = self.reply.await_args.args[0]
            self.assertIn(opening, system["content"])
            self.assertEqual(user["content"], self.data["words"])

    async def test_relevant_notes_only_and_real_tests_in_both_styles(self):
        same = {"text": "Работа над заявкой занимает всё время."}
        other = {"text": "Работа в саду мне нравится."}
        tests = [{"name": "Копинг", "text": "Сначала обдумываю ситуацию."}]
        for style in ("listen", "solve"):
            self.memory.return_value = {"entries": [other, same], "tests": tests}
            result = await self.client.post(self.path, json={**self.data, "style": style})
            self.assertEqual(result.status_code, 200)
            system, user = self.reply.await_args.args[0]
            self.assertIn(topic_chat.STYLES[style], system["content"])
            self.assertEqual(json.loads(user["content"])["memory"], {"related": [same], "tests": tests})

    async def test_explicit_recall_preserves_history_and_no_filter_on_requested_entries(self):
        self.memory.return_value = {"entries": [{"text": "Я у моря."}], "tests": []}
        result = await self.client.post(self.path, json={**self.data, "words": "Помнишь мою запись?"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(self.recent.await_args.kwargs, {"exclude": []})
        self.assertIn("Я у моря.", self.reply.await_args.args[0][-1]["content"])
