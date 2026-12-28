from datetime import datetime
from types import SimpleNamespace
import unittest

from fastapi import HTTPException

from backend.database.models import DiaryEntry
from backend.diary_journey import Reflection, apply_reflection, report_notes, suggested_step
from backend.diary_questions import GENERAL, TOPICS, diary_questions


class DiaryJourneyTests(unittest.TestCase):
    def test_questions_change_for_each_axis_in_all_twenty_tests(self):
        self.assertEqual(len(TOPICS), 20)
        for test_id in TOPICS:
            variants = set()
            for second in range(11):
                for first in (0, 6):
                    row = SimpleNamespace(name="Текст", range_from=second * 100 + first,
                                          range_to=second * 100 + (5 if not first else 10))
                    questions = diary_questions(test_id, row)
                    self.assertEqual(len(set(questions)), 4)
                    self.assertTrue(all(q.endswith("?") for q in questions))
                    self.assertNotEqual(questions, GENERAL)
                    variants.add(tuple(questions))
            self.assertEqual(len(variants), 4)
        self.assertEqual(diary_questions(999, row), GENERAL)
        self.assertEqual(diary_questions(2, None), GENERAL)

    def test_no_step_or_game_for_incomplete_answers_and_no_action(self):
        for score in (-1, None, 90):
            entry = DiaryEntry(updated_at=datetime.utcnow(), portrait_match_score=score,
                               portrait_match_explanation="## Могу предложить попробовать\nДействие не предлагается."
                               "\n## Что проверить после\n*Что изменилось?*")
            self.assertIsNone(suggested_step(entry))
            with self.assertRaises(HTTPException):
                apply_reflection(entry, Reflection(version=entry.updated_at.isoformat(), action="take"))
            self.assertIsNone(entry.journey)

    def test_skipped_step_does_not_count_as_experience(self):
        entry = DiaryEntry(updated_at=datetime.utcnow(), portrait_match_score=80,
                           journey={"fit": "Похоже", "step": "Сделай паузу", "check": "Что изменилось?"})
        self.assertEqual(report_notes(entry.journey), "\nОтклик на разбор: Похоже")
        apply_reflection(entry, Reflection(version=entry.updated_at.isoformat(), action="defer"))
        self.assertEqual(entry.journey, {"fit": "Похоже"})
