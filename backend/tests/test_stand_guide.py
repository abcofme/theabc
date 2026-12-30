"""Данные одной записи, допуск к результатам и переход от намерения к попытке."""
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from backend.api.routers import guide


class StepTests(unittest.TestCase):
    def setUp(self):
        self.entry = SimpleNamespace(journey={"priority": "Сон"}, portrait_match_score=None)

    def act(self, action, **kwargs):
        self.entry.journey = guide.update_step(self.entry, guide.Step(version="v", action=action, **kwargs))
        return self.entry.journey

    def test_explicit_attempt_and_one_result(self):
        self.act("plan", step="Отложить рабочую переписку", concern=1)
        with self.assertRaises(HTTPException):
            self.act("finish", outcome=guide.OUTCOMES[1])
        with self.assertRaises(HTTPException):
            self.act("plan", step="Ещё один шаг")
        self.act("attempt")
        journal = self.act("finish", outcome=guide.OUTCOMES[2])
        self.assertEqual(journal["outcome"], "Стало труднее")
        self.assertEqual(journal["concern"], 1)
        self.assertEqual(journal["priority"], "Сон")
        with self.assertRaises(HTTPException):
            self.act("finish", outcome=guide.OUTCOMES[0])

    def test_next_action_and_local_dates(self):
        day = guide.datetime.now(guide.timezone.utc).date()
        self.act("plan", step="Убрать телефон", concern=1)
        self.act("attempt", day=day)
        saved = self.act("finish", day=day, outcome="Дам себе время")
        self.assertEqual(saved["attempted_on"], day.isoformat())
        self.assertEqual(saved["finished_on"], day.isoformat())
        self.assertEqual(saved["outcome"], "Дам себе время")

    def test_defer_clears_attempt(self):
        self.act("plan", step="Убрать телефон")
        self.act("attempt")
        with self.assertRaises(HTTPException):
            self.act("finish", outcome="4")
        self.assertEqual(self.act("defer"), {"priority": "Сон"})

    def test_without_suggestion_and_sensitive(self):
        with self.assertRaises(HTTPException):
            self.act("take")
        self.entry.portrait_match_score = -1
        with self.assertRaises(HTTPException):
            self.act("plan", step="Дело")

    def test_advice_is_from_the_actual_answer(self):
        self.entry.portrait_match_score = 60
        self.entry.portrait_match_explanation = (
            "## Могу предложить попробовать\nСделать паузу\n## Что проверить после\nСтало легче?"
        )
        result = self.act("take", step="Подмена", fit="Похоже", concern=0)
        self.assertEqual(result["step"], "Сделать паузу")
        self.assertEqual(result["fit"], "Похоже")
        self.assertEqual(self.act("defer"), {"priority": "Сон", "reviewed": True, "fit": "Похоже"})


class QuestionsTests(unittest.IsolatedAsyncioTestCase):
    async def test_stand_only_uses_its_own_limiter_and_ai(self):
        from deploy.testing import guide as preview

        data = guide.Interest(test_id=3, topic=0)
        result = SimpleNamespace(test_id=3, progress_id=47, text="Мой результат", name="Уверенность")
        rows = [f"Что для меня важно в случае {index}?" for index in range(4)]
        reply = {"choices": [{"message": {"content": json.dumps(rows)}}]}
        with (
            patch.object(guide, "latest", AsyncMock(return_value=result)),
            patch.object(guide.async_redis, "get", AsyncMock(return_value=None)),
            patch.object(guide.async_redis, "set", AsyncMock(return_value=True)),
            patch.object(guide, "_request", AsyncMock()) as production,
            patch.object(preview.guests, "limit", AsyncMock()) as limiter,
            patch.object(preview, "_request", AsyncMock(return_value=reply)) as request,
        ):
            answer = await preview.questions(data, None, {"id": -5}, None)
            self.assertEqual(answer["questions"], rows)
            limiter.assert_awaited_once_with(None, "guide", 20, 90, 60)
            request.assert_awaited_once()
            self.assertEqual(request.await_args.args[1], "v1/chat/completions")
            production.assert_not_awaited()

    async def test_questions_only_forward_to_configured_secure_agent(self):
        payload = {"messages": [{"role": "user", "content": "Мой результат"}]}
        with patch.object(guide.httpx, "AsyncClient") as client:
            with patch.object(guide, "ai_endpoint", return_value=("http://test-ember/v1/chat/completions", "token")):
                with self.assertRaises(HTTPException):
                    await guide._request(payload)
                client.assert_not_called()
            url = "https://agent.example.org/v1/chat/completions"
            post = client.return_value.__aenter__.return_value.post
            post.return_value = SimpleNamespace(raise_for_status=lambda: None, json=lambda: {"choices": []})
            with patch.object(guide, "ai_endpoint", return_value=(url, "token")):
                await guide._request(payload)
            post.assert_awaited_once_with(url, json=payload, headers={"Authorization": "Bearer token"})

    def test_questions_avoid_scales_but_allow_concrete_time_and_actions(self):
        rows = ["Что я могу сделать за 5 минут?", "Кому я могу написать сегодня?",
                "Когда мне удалось ответить иначе?", "Какой маленький шаг сделает разговор легче?"]
        self.assertEqual(guide.parse_questions(json.dumps(rows, ensure_ascii=False).encode()), rows)
        for question in [
            "Как я оцениваю сон по шкале от 1 до 5?", "Сколько баллов у меня сегодня?",
            "Моя тревога сейчас от одного до десяти?", "Как мне сейчас (1–5)?",
            "Я бы поставил себе 4 из 5?", "На сколько процентов я доволен?",
            "Насколько мне трудно?", "Как сильно я устал?",
            "Сегодня моя энергия низкая, средняя или высокая?", "Мне легче или труднее?",
        ]:
            with self.subTest(question=question):
                self.assertEqual(guide.parse_questions(json.dumps([*rows[:3], question])), [])

    async def test_old_scale_and_invalid_cache_are_replaced_with_valid_bank_questions(self):
        data = guide.Interest(test_id=3, topic=1, concern=1)
        result = SimpleNamespace(test_id=3, progress_id=47, text="Мой результат", name="Уверенность")
        bank = guide.diary_questions(3, None)
        scale = "Как я оценю тревогу от 1 до 5?"
        invalid = json.dumps([scale, *bank[:3]])
        reply = {"choices": [{"message": {"content": invalid}}]}

        def load(slot):
            return cached

        def store(slot, encoded, ex, nx=False):
            nonlocal cached
            if nx and cached is not None:
                return False
            cached = encoded.encode()
            return True

        for old in [invalid.encode(), b"{", b"\xff"]:
            with self.subTest(old=old):
                cached = old
                with patch.object(guide, "latest", AsyncMock(return_value=result)), \
                        patch.object(guide, "reserve", AsyncMock()), \
                        patch.object(guide.async_redis, "get", AsyncMock(side_effect=load)), \
                        patch.object(guide.async_redis, "set", AsyncMock(side_effect=store)), \
                        patch.object(guide, "bank_questions", AsyncMock(return_value=bank)), \
                        patch.object(guide, "_request", AsyncMock(return_value=reply)) as request:
                    focus = {"test_id": 3, "question": scale, "guide_key": "a" * 64}
                    with self.assertRaises(HTTPException) as error:
                        await guide.checked_question(None, 5, focus)
                    self.assertEqual(error.exception.status_code, 409)
                    answer = await guide.questions(data, {"id": 5}, None)
                    self.assertEqual(answer["questions"], [*guide.contextual(data, []), *bank[:3]])
                    self.assertEqual(json.loads(cached), answer["questions"])
                    self.assertEqual(await guide.questions(data, {"id": 5}, None), answer)
                    request.assert_awaited_once()

    async def test_saved_question_is_bound_to_owner_and_latest_progress(self):
        rows = [f"Что для меня важно в случае {index}?" for index in range(4)]
        self.assertEqual(guide.parse_questions(json.dumps(rows)), rows)
        self.assertEqual(guide.parse_questions(json.dumps(rows[:3])), [])
        self.assertEqual(guide.parse_questions(json.dumps([rows[1]] * 4)), [])
        key = "a" * 64
        result = SimpleNamespace(test_id=3, progress_id=47)
        focus = {"test_id": 3, "question": rows[2], "guide_key": key}
        lookup = AsyncMock(side_effect=lambda k: json.dumps(rows) if k == f"guide:5:47:{key}" else None)
        with patch.object(guide, "load_analysis_test_results", AsyncMock(return_value=[result])), \
                patch.object(guide.async_redis, "get", lookup):
            self.assertEqual(await guide.checked_question(None, 5, focus), {"test_id": 3, "question": rows[2]})
            for owner, question in [(6, focus), (5, {**focus, "question": "Другой текст?"})]:
                with self.assertRaises(HTTPException):
                    await guide.checked_question(None, owner, question)
            result.progress_id = 48
            with self.assertRaises(HTTPException):
                await guide.checked_question(None, 5, focus)

    async def test_timeout_keeps_context_real_scales_and_owner_check(self):
        result = SimpleNamespace(test_id=3, progress_id=47, text='Баллы: 607', name='Уверенность')
        progress = SimpleNamespace(value=607, hardcode_value=None)
        match = SimpleNamespace(name='Результат', range_from=606, range_to=610)
        session = SimpleNamespace(scalar=AsyncMock(side_effect=[progress, match]))
        data = guide.Interest(test_id=3, topic=1, concern=1)
        cache = {}
        def store(slot, encoded, **kwargs):
            cache[slot] = encoded
            return True

        with patch.object(guide, "latest", AsyncMock(return_value=result)), \
                patch.object(guide, "reserve", AsyncMock()), \
                patch.object(guide.async_redis, "get", AsyncMock(side_effect=cache.get)), \
                patch.object(guide.async_redis, "set", AsyncMock(side_effect=store)), \
                patch.object(guide, "_request", AsyncMock(side_effect=TimeoutError)) as request:
            answer = await guide.questions(data, {"id": 5}, session)
            rows = answer["questions"]
            self.assertIn("переписке", rows[0])
            self.assertIn("трудно уснуть", rows[0])
            self.assertEqual(rows[1:], guide.diary_questions(3, match)[:3])
            self.assertEqual(guide.parse_questions(json.dumps(rows)), rows)
            self.assertEqual(await guide.questions(data, {"id": 5}, session), answer)
            self.assertEqual(request.await_count, 1)
            for question in rows:
                focus = dict(test_id=3, guide_key=answer["guide_key"], question=question)
                self.assertEqual((await guide.checked_question(session, 5, focus))["question"], question)
                with self.assertRaises(HTTPException):
                    await guide.checked_question(session, 6, focus)

    def test_context_is_explicit_even_after_an_unrelated_ai_response(self):
        rows = [f"Что я могу сделать в случае {n}?" for n in range(4)]
        for concern in [None, 0, 1, 2, 3]:
            for topic in range(len(guide.TOPICS)):
                data = guide.Interest(test_id=11, topic=topic, concern=concern)
                result = guide.contextual(data, rows)
                self.assertEqual(rows[1:], result[1:])
                self.assertEqual(guide.parse_questions(json.dumps(result)), result)
                if topic:
                    self.assertIn(guide.SCENES[topic], result[0])
                if concern is not None:
                    self.assertIn(guide.FEELINGS[concern], result[0])
        data = guide.Interest(test_id=11, topic=1, concern=0)
        rows[0] = "Как я замечаю стресс в переписке?"
        self.assertEqual(guide.contextual(data, rows), rows)

    def test_eight_interpretations_keep_both_scales_and_specific_advice(self):
        self.assertEqual(len(guide.READINGS), 8)
        advice = set()
        for title, (scales, reading, step) in guide.READINGS.items():
            raw = title + ":\nИсходное описание.\nЕщё одна строка."
            text = guide.test_wording(raw)
            self.assertNotIn(title.split(" (")[0], text)
            self.assertNotIn("Исходное", text)
            self.assertIn(scales, text)
            self.assertIn(reading, text)
            self.assertIn(step, text)
            self.assertEqual(guide.test_wording("Баллы: 607\n" + raw), "Баллы: 607\n" + text)
            self.assertEqual(guide.test_wording(text), text)
            advice.add(step)
        self.assertEqual(len(advice), 8)
        other = "Другой тест (Высокая активность + Низкое внимание): описание"
        self.assertEqual(guide.test_wording(other), other)
