"""Данные одной записи, допуск к результатам и переход от намерения к попытке."""
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from deploy.testing import guide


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
