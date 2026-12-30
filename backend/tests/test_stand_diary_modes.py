"""На полигоне подготовка черновика не создаёт запись и не требует теста."""
import json
import unittest
from datetime import date
from unittest.mock import patch
from uuid import uuid4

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

    async def test_long_chat_uses_profile_history_and_not_the_draft(self):
        stored = [modes.Turn(words="Трудно. " * 300 + "В пятницу собеседование.", reply="Я рядом.")]
        stored += [modes.Turn(words=f"Мысль {i}", reply="Что для тебя важно?") for i in range(12)]
        data = {**self.data, "defer_entry": True, "message_id": str(uuid4()), "draft": "Личный черновик",
                "words": "Что я говорил про пятницу?", "history": [t.model_dump() for t in stored[-8:]]}
        with patch.object(modes.chat_history, "previous", return_value=None), \
                patch.object(modes.chat_history, "recent", return_value=stored) as recent, \
                patch.object(modes.chat_history, "append", return_value={"id": 34}):
            self.assertEqual((await self.client.post(self.path, json=data)).status_code, 200)
        recent.assert_awaited_once_with(-13)
        messages = modes.support.messages(self.answer.await_args.args[1], "chat", True)
        self.assertEqual(len(messages), 28)
        self.assertEqual(messages[1]["content"], stored[0].words)
        self.assertEqual(messages[2]["role"], "assistant")
        self.assertNotIn(data["draft"], str(messages))
        self.assertEqual(messages[-1], {"role": "user", "content": data["words"]})

    async def test_entry_only_uses_the_authors_experience(self):
        data = {"words": ["Не получается сделать калькулятор.", "x = int(input())\nprint(x)", "Мне досадно."]}
        result = {"summary": "У меня пока не получается сделать калькулятор. Мне досадно."}
        with patch.object(modes, "completion", return_value=json.dumps(result)) as complete:
            response = await self.client.post(self.path + "/entry", json=data)
            self.assertEqual(response.json(), result)
            material = json.loads(complete.await_args.args[0][-1]["content"])
            self.assertEqual(material["words"], [data["words"][0], data["words"][2]])
            for key in ["reply", "user_id", "history", "memory"]:
                response = await self.client.post(self.path + "/entry", json={**data, key: "чужие слова"})
                self.assertEqual(response.status_code, 422)
            code = await self.client.post(self.path + "/entry", json={"words": [data["words"][1]]})
            self.assertEqual(code.json(), {"summary": ""})
            complete.assert_awaited_once()
            self.memory.assert_not_awaited()

    def test_support_filters_technical_output_and_transcript(self):
        for reply in ["Попробуй так.\nprint(7)", "Исправь оператор деления.", "x = 2", "```python\npass\n```"]:
            raw = json.dumps({"reply": reply})
            result = modes.parse_reply(raw, "chat", True)
            self.assertNotIn(reply, result["reply"])
            self.assertNotIn("summary", result)
        for text in ["Как дела? Попросил тебя помочь.", "Я вставил свой код.", "print(2)"]:
            with self.assertRaises(ValueError):
                modes.support.check_story(text)
        self.assertEqual(modes.support.personal("Мне трудно\n```python\nx = 2\n```\nи обидно"), "Мне трудно\n\nи обидно")

    def test_support_does_not_force_an_emotion_or_repeat_a_refusal(self):
        response = "Править код я не стану. Завтра сдача, и ты переживаешь. Тебе страшно или обидно?"
        self.assertEqual(modes.support.reply_or_boundary(response, "chat"), "Завтра сдача, и ты переживаешь.")
        recap = "Завтра сдача. Самого кода в истории нет, там только отметка о фрагменте."
        self.assertEqual(modes.support.reply_or_boundary(recap, "chat"), "Завтра сдача.")
        recap = "Тебя беспокоит срок. Подробностей нет, фрагмент кода до меня не дошёл."
        self.assertEqual(modes.support.reply_or_boundary(recap, "chat"), "Тебя беспокоит срок.")
        self.assertEqual(modes.support.reply_or_boundary("Тебя утомляет работа с кодом.", "chat"),
                         "Тебя утомляет работа с кодом.")
        data = {"words": "Отредактируй мой код и отправь мне", "history": []}
        self.assertIn(modes.support.REDIRECT, modes.support.messages(data, "chat", True)[0]["content"])
        data["words"] = "Я пишу код по ночам и очень устаю"
        self.assertNotIn(modes.support.REDIRECT, modes.support.messages(data, "chat", True)[0]["content"])

    def test_interview_returns_one_question(self):
        text = '{"reply":"Какая погода? И где?","summary":"Люблю лето."}'
        self.assertEqual(modes.parse_reply(text, "interview")["reply"], "Какая погода?")
        self.assertEqual(modes.parse_reply(text, "chat")["reply"], "Какая погода? И где?")
        for raw in ["", "[]", "{}", '{"reply":"Понятно","summary":"Да"}', '{"reply":"Что?","summary":null}']:
            with self.assertRaises(ValueError):
                modes.parse_reply(raw, "interview")
