"""Разговор по теме использует общий механизм сохранения и проверки сообщений."""
import json
import unittest
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException

from backend.api.routers import chat_history, diary_modes, topic_chat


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
        self.append = self.enterContext(patch.object(chat_history, "append", return_value={"id": 13}))
        self.reserve = self.enterContext(patch.object(diary_modes, "reserve"))
        self.memory = self.enterContext(patch.object(diary_modes, "memory", return_value={"tests": [], "entries": []}))
        self.reply = self.enterContext(patch.object(diary_modes, "completion", return_value='{"reply":"Я рядом."}'))

    async def test_topics_reject_custom_instructions_and_stay_separate_from_legacy_chat(self):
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

    async def test_real_sources_only_and_no_retake_even_for_a_bad_model_choice(self):
        for selection, expected in [
            ({"source": 5}, {"kind": "source", "id": 5}),
            ({"offer": 5}, None), ({"offer": 14}, None), ({"source": 14}, None),
            ({"source": [5], "offer": "5"}, None), ({"offer": 923}, None),
        ]:
            self.memory.return_value = {"entries": [], "tests": [
                {"id": 5, "name": "Копинг", "text": "Сначала обдумываю ситуацию."},
            ]}
            self.reply.return_value = json.dumps({"reply": "Может помочь пауза.", **selection})
            result = await self.client.post(self.path, json={
                **self.data, "topic": "diary", "allow_offer": True, "hint_test_id": 5,
                "words": "Хочу тест про стресс", "question": "Что я делаю в трудной ситуации?",
            })
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json().get("test"), expected)
            payload = json.loads(self.reply.await_args.args[0][-1]["content"])
            self.assertEqual(payload["question"], "Что я делаю в трудной ситуации?")
            self.assertEqual(payload["memory"]["tests"][0]["id"], 5)

    async def test_offer_is_optional_and_silent_while_listening_or_declining(self):
        self.reply.return_value = '{"reply":"Я рядом.","offer":5}'
        for overrides, show in [
            ({}, False),
            ({"words": "Хочу тест про стресс"}, True),
            ({"words": "Хочу тест про стресс", "style": "listen"}, False),
            ({"words": "Хочу тест про стресс", "allow_offer": False}, False),
            ({"history": [{"words": "Переживаю из-за работы", "reply": "Что случилось?"}]}, True),
            ({"words": "Не хочу проходить тест про стресс"}, False),
        ]:
            self.memory.return_value = {"entries": [], "tests": []}
            result = await self.client.post(self.path, json={**self.data, "allow_offer": True, **overrides})
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.json().get("test"), {"id": 5, "kind": "offer"} if show else None)

    async def test_discuss_result_requires_owned_result_and_keeps_conversation(self):
        data = {**self.data, "discuss_test_id": 5, "words": "Тест пройден · Реакция на стресс",
                "entry_turn_ids": [32], "allow_offer": True}
        result = await self.client.post(self.path, json=data)
        self.assertEqual(result.status_code, 422)
        self.reply.assert_not_awaited()
        found = {"id": 5, "name": "Копинг", "text": "Чаще составляешь план."}
        self.memory.return_value = {"entries": [], "tests": [found, {"id": 6, "name": "Запас сил", "text": "Другое"}]}
        result = await self.client.post(self.path, json=data)
        self.assertEqual(result.json()["test"], {"id": 5, "kind": "source"})
        self.assertEqual(self.recent.await_args.kwargs, {"ids": [32]})
        system, message = self.reply.await_args.args[0]
        self.assertIn("Только что пройден тест 5", system["content"])
        self.assertEqual(json.loads(message["content"])["memory"]["tests"], [found])

    async def test_stress_alone_never_routes_to_mood_swings(self):
        self.reply.return_value = '{"reply":"Непросто, когда столько дел сразу.","offer":14}'
        data = {**self.data, "hint_test_id": 5, "words": "Из-за стресса откладываю дела.",
                "history": [{"words": "На работе завал", "reply": "Как ты?"}], "allow_offer": True}
        result = await self.client.post(self.path, json=data)
        self.assertNotIn("test", result.json())
        self.memory.return_value = {"entries": [], "tests": []}
        result = await self.client.post(self.path, json={**data, "words": "Подбери тест на стресс"})
        self.assertEqual(result.json()["test"], {"id": 5, "kind": "offer"})

    async def test_discussion_pins_result_and_uses_relevant_notes_without_a_new_offer(self):
        note = {"text": "Я откладываю задачу, когда сдвигаются сроки."}
        self.memory.return_value = {"entries": [{"text": "Сходили в кино."}, note], "tests": [
            {"id": 6, "name": "Запас сил", "text": "Кратко", "progress_id": 10, "reading": "Другой текст"},
            {"id": 5, "name": "Копинг", "text": "Начало", "progress_id": 40, "reading": "Полная интерпретация"},
        ]}
        self.reply.return_value = '{"reply":"Начни с малого.","source":5,"offer":14}'
        data = {**self.data, "topic": "diary", "words": "Как сделать первый шаг?",
                "discussion": {"test_id": 5, "progress_id": 40, "opening": True, "suggested": True}}
        result = await self.client.post(self.path, json=data)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["test"], {"kind": "source", "id": 5})
        system, message = self.reply.await_args.args[0]
        self.assertIn("готовый вопрос", system["content"])
        self.assertEqual(json.loads(message["content"])["memory"], {"related": [note], "tests": [
            {"id": 5, "name": "Копинг", "text": "Полная интерпретация"},
            {"id": 6, "name": "Запас сил", "text": "Кратко"},
        ]})
        self.append.assert_awaited_once()

    async def test_discussion_never_silently_substitutes_another_result(self):
        for tests in ([], [{"id": 5, "progress_id": 41}], [{"id": 6, "progress_id": 40}]):
            self.memory.return_value = {"tests": tests, "entries": []}
            result = await self.client.post(self.path, json={
                **self.data, "discussion": {"test_id": 5, "progress_id": 40, "opening": False},
            })
            self.assertEqual(result.status_code, 409)
        self.reply.assert_not_awaited()
        self.append.assert_not_awaited()

    async def test_new_question_uses_multiple_results_and_only_related_entries(self):
        career = {"id": 4, "name": "Профессии", "text": "Кратко", "reading": "Интерес к людям и творчеству",
                  "progress_id": 41}
        motivation = {"id": 18, "name": "Мотивация", "text": "Увлекает сам процесс", "progress_id": 61}
        note = {"text": "Мне интересно думать о работе с людьми."}
        self.memory.return_value = {"entries": [{"text": "Сроки сжимаются, я в стрессе."}, note], "tests": [
            {"id": 5, "name": "Стресс", "text": "Берёшь паузу"}, motivation, career,
        ]}
        self.reply.return_value = json.dumps({
            "reply": "Можно попробовать себя в наставничестве.", "source": [4, 18, 83, 4, "5", {}], "offer": 6,
        })
        result = await self.client.post(self.path, json={
            **self.data, "history": [{"words": "Не успеваю к сроку", "reply": "Что случилось?"}],
            "words": "Судя по моим тестам, какая работа мне подходит больше всего?", "allow_offer": True,
        })
        self.assertEqual(result.status_code, 200)
        system, *_, last = self.reply.await_args.args[0]
        self.assertNotIn(topic_chat.OPENINGS["stress"], system["content"])
        self.assertIn(topic_chat.PROFILE, system["content"])
        self.assertNotIn(topic_chat.TESTS, system["content"])
        memory = json.loads(last["content"])["memory"]
        self.assertEqual(memory["related"], [note])
        self.assertEqual(memory["tests"][0]["text"], "Интерес к людям и творчеству")
        self.assertNotIn("progress_id", last["content"])
        self.assertEqual(result.json()["test"], {"kind": "source", "id": 4, "results": [
            {"id": 4, "progress_id": 41}, {"id": 18, "progress_id": 61},
        ]})

    async def test_chat_starters_do_not_require_tests_or_invent_sources(self):
        for style in ("tests", "self", "situation", "listen"):
            self.memory.return_value = {"entries": [], "tests": []}
            self.reply.return_value = '{"reply":"Я рядом.","source":[4,18],"offer":5}'
            result = await self.client.post(self.path, json={**self.data, "topic": "diary", "style": style})
            self.assertEqual(result.status_code, 200)
            self.assertNotIn("test", result.json())
            self.assertIn(topic_chat.STYLES[style], self.reply.await_args.args[0][0]["content"])

    async def test_no_career_inference_from_unrelated_story_without_tests(self):
        result = await self.client.post(self.path, json={
            **self.data, "topic": "diary", "words": "Что говорят мои тесты о выборе профессии?",
            "history": [{"words": "Стараюсь для друзей", "reply": "Сколько сил уходит."}],
        })
        self.assertEqual(result.status_code, 200)
        self.assertIn(topic_chat.NO_RESULTS, self.reply.await_args.args[0][0]["content"])
        self.assertNotIn("test", result.json())

    async def test_career_discussion_and_picker_are_different_requests(self):
        req = topic_chat.TopicMessage(**self.data)
        for text in ("Какая работа мне подойдёт исходя из тестов?", "Кем мне работать?",
                     "Что общего в моих результатах?", "Сравни мои тесты по общению"):
            self.assertTrue(topic_chat.profile_request(req, text), text)
        for text in ("Какой тест пройти для выбора работы?", "Подбери тест по профориентации",
                     "Хочу выговориться без тестов", "На работе опять переносят сроки"):
            self.assertFalse(topic_chat.profile_request(req, text), text)

    async def test_first_test_from_welcome_has_no_assumed_prior_story(self):
        self.memory.return_value = {"tests": [{"id": 4, "text": "Интерес к людям"}], "entries": []}
        result = await self.client.post(self.path, json={**self.data, "topic": "diary", "style": "tests",
                                                         "discuss_test_id": 4, "words": "Тест пройден"})
        self.assertEqual(result.json()["test"], {"kind": "source", "id": 4})
        self.assertNotIn("Вернись к ситуации", self.reply.await_args.args[0][0]["content"])

    async def test_main_endpoint_never_selects_tests(self):
        self.reply.return_value = '{"reply":"Я рядом.","source":5,"offer":6}'
        path = self.path.removesuffix("/topic")
        data = {key: value for key, value in self.data.items() if key not in {"topic", "style"}}
        result = await self.client.post(path, json=data)
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("test", result.json())
        self.assertNotIn('"offer"', self.reply.await_args.args[0][0]["content"])
        result = await self.client.post(path, json={**data, "allow_offer": True})
        self.assertEqual(result.status_code, 422)

    async def test_retry_reuses_context_and_does_not_duplicate_a_turn_or_quota(self):
        self.reply.side_effect = [diary_modes.InterruptedReply(), '{"reply":"Похоже, нужна пауза.","source":5}']
        self.memory.return_value = {"entries": [], "tests": [{"id": 5, "name": "Копинг", "text": "Переждать"}]}
        result = await self.client.post(self.path, json={**self.data, "discuss_test_id": 5})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["test"]["id"], 5)
        self.assertEqual(self.reply.await_count, 2)
        first, retry = self.reply.await_args_list
        self.assertEqual(first.args[0], retry.args[0])
        self.append.assert_awaited_once()
        self.reserve.assert_awaited_once()

    async def test_retry_stops_after_one_attempt_and_never_retries_rejections(self):
        for status, attempts in [(503, 2), (429, 1), (422, 1)]:
            self.memory.return_value = {"entries": [], "tests": []}
            self.reply.reset_mock()
            self.reply.side_effect = diary_modes.InterruptedReply() if status == 503 else HTTPException(status)
            result = await self.client.post(self.path, json=self.data)
            self.assertEqual(result.status_code, status)
            self.assertEqual(self.reply.await_count, attempts)
            self.append.assert_not_awaited()
