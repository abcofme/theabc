"""Подготовка черновика не создаёт запись и не требует теста."""
import json
import unittest
from datetime import date
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException

from backend.api.routers import diary_modes as modes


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
        self.reserve = self.enterContext(patch.object(modes, "reserve"))
        self.memory = self.enterContext(patch.object(modes, "memory", return_value={"entries": [], "tests": []}))
        self.result = {"reply": "Что запомнилось?", "summary": "Я у моря."}
        self.answer = self.enterContext(patch.object(modes, "generate", return_value=self.result))
        self.path = "/api/diary/conversation"
        self.data = {"day": "2026-12-30", "words": "Я у моря.", "mode": "chat"}

    async def test_app_and_stand_use_configured_agent_only(self):
        messages = [{"role": "user", "content": "Мне спокойно."}]
        with patch.object(modes.httpx, "AsyncClient") as client:
            post = client.return_value.__aenter__.return_value.post
            post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://example.org"),
                                              json={"choices": [{"message": {"content": "Ответ"}}]})
            for url in ("http://example.org", None):
                with patch.object(modes, "ai_endpoint", return_value=(url, "key")), self.assertRaises(HTTPException):
                    await modes.completion(messages, 850)
            post.assert_not_awaited()
            for url in ("https://example.org/v1/chat/completions", "http://test-ember:8001/v1/chat/completions"):
                with patch.object(modes, "ai_endpoint", return_value=(url, "key")):
                    self.assertEqual(await modes.completion(messages, 850), "Ответ")
                post.assert_awaited_with(url, json={"model": modes.AI_MODEL, "messages": messages, "max_tokens": 850},
                                         headers={"Authorization": "Bearer key"})

    async def test_each_reply_gets_current_profile_materials_even_with_old_switch_off(self):
        for i, flags in enumerate(({}, {"remember": False}, {"remember": True})):
            self.memory.return_value = {
                "entries": [{"date": "2026-12-19", "text": f"Прогулка {i}"}],
                "tests": [{"name": "Общение", "text": "Легко знакомиться"}],
            }
            response = await self.client.post(self.path, json={**self.data, **flags, "defer_entry": True})
            self.assertEqual(response.json(), self.result)
            self.assertIn("no-store", response.headers["cache-control"])
            self.memory.assert_awaited_with(-13, date(2026, 12, 30), include_entries=True)
            self.assertEqual(self.memory.await_count, i + 1)
            self.reserve.assert_awaited_with(-13, "diary-chat")
            messages = modes.support.messages(self.answer.await_args.args[1], True)
            current = json.loads(messages[-1]["content"])
            self.assertEqual(current, {"memory": self.memory.return_value, "words": self.data["words"]})

    async def test_new_entry_keeps_tests_and_does_not_request_past_entries(self):
        self.memory.return_value = {"entries": [], "tests": [{"name": "Общение", "text": "Легко знакомиться"}]}
        for words in ["Привет!", "Не знаю, о чём я думаю", "Пишу в дневнике", "Новая запись",
                      "Мы говорили с папой о работе", "Давай продолжим", "Не хочу возвращаться к прошлой записи."]:
            data = {**self.data, "words": words, "entry_turn_ids": [], "defer_entry": True}
            self.assertEqual((await self.client.post(self.path, json=data)).status_code, 200)
            self.memory.assert_awaited_with(-13, date(2026, 12, 30), include_entries=False)
            current = self.answer.await_args.args[1]
            self.assertEqual(current["history"], [])
            self.assertEqual(current["memory"]["tests"], self.memory.return_value["tests"])

    def test_explicit_recall(self):
        for words in ["Помнишь наш разговор?", "Что я писала сегодня?", "Расскажи о предыдущей записи",
                      "Напомни, что я решил", "Вспомним, с чего начали", "О чём мы вчера говорили?",
                      "Давай вернёмся к нашей теме", "Что в моих записях повторяется?"]:
            self.assertTrue(modes.support.recall_requested(words), words)

    async def test_legacy_client_can_continue_with_edited_draft(self):
        data = {**self.data, "mode": "interview", "draft": "Мне спокойно на берегу.",
                "history": [{"words": "Море и https://example.net", "reply": self.result["reply"]}],
                "words": "Волны", "remember": True}
        response = await self.client.post(self.path, json=data)
        self.assertEqual(response.status_code, 200)
        self.memory.assert_awaited_once_with(-13, date(2026, 12, 30), include_entries=True)
        req, payload = self.answer.await_args.args
        self.assertEqual(req.mode, "interview")
        self.assertEqual(payload["draft"], data["draft"])
        self.assertEqual(payload["history"][0]["words"], "Море и …")
        self.assertNotIn("memory", payload)

    async def test_no_injected_profile_or_note_mode_or_cross_origin(self):
        for bad in [{"mode": "note"}, {"memory": {}}, {"user_id": 25}, {"words": " "}, {"words": "а" * 6001},
                    {"entry_turn_ids": [0]}, {"entry_turn_ids": [1] * 33}, {"entry_turn_ids": [True]},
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
        recent.assert_awaited_once_with(modes.chat_history.get_turns(), -13, ids=None)
        messages = modes.support.messages(self.answer.await_args.args[1], True)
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
            result = modes.parse_reply(raw, True)
            self.assertNotIn(reply, result["reply"])
            self.assertNotIn("summary", result)
        for text in ["Как дела? Попросил тебя помочь.", "Я вставил свой код.", "print(2)"]:
            with self.assertRaises(ValueError):
                modes.support.check_story(text)
        self.assertEqual(modes.support.personal("Мне трудно\n```python\nx = 2\n```\nи обидно"), "Мне трудно\n\nи обидно")

    def test_support_does_not_force_an_emotion_or_repeat_a_refusal(self):
        response = "Править код я не стану. Завтра сдача, и ты переживаешь. Тебе страшно или обидно?"
        self.assertEqual(modes.support.reply_or_boundary(response), "Завтра сдача, и ты переживаешь.")
        recap = "Завтра сдача. Самого кода в истории нет, там только отметка о фрагменте."
        self.assertEqual(modes.support.reply_or_boundary(recap), "Завтра сдача.")
        recap = "Тебя беспокоит срок. Подробностей нет, фрагмент кода до меня не дошёл."
        self.assertEqual(modes.support.reply_or_boundary(recap), "Тебя беспокоит срок.")
        self.assertEqual(modes.support.reply_or_boundary("Тебя утомляет работа с кодом."),
                         "Тебя утомляет работа с кодом.")
        data = {"words": "Отредактируй мой код и отправь мне", "history": []}
        self.assertIn(modes.support.REDIRECT, modes.support.messages(data, True)[0]["content"])
        data["words"] = "Я пишу код по ночам и очень устаю"
        self.assertNotIn(modes.support.REDIRECT, modes.support.messages(data, True)[0]["content"])

    def test_paragraphs_and_open_offer_survive_filtering(self):
        text = "Здорово!\n\nХочешь рассказать или просто отпразднуем?"
        self.assertEqual(modes.support.reply_or_boundary(text), text)

    def test_chat_accepts_replies_without_a_question(self):
        text = '{"reply":"Я рядом.","summary":"Люблю лето."}'
        self.assertEqual(modes.parse_reply(text)["reply"], "Я рядом.")
        for raw in ["", "[]", "{}", '{"reply":"","summary":"Да"}', '{"reply":"Что?","summary":null}']:
            with self.assertRaises(ValueError):
                modes.parse_reply(raw)
