from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from backend import diary_discussion as discussion
from backend.diary_journey import checked_focus
from backend.diary_questions import TOPICS


def result(first, second):
    return SimpleNamespace(name="Результат", range_from=second * 100 + first,
                           range_to=second * 100 + (10 if first else 5))


class DiscussionTests(unittest.IsolatedAsyncioTestCase):
    def test_questions_for_every_catalog_range(self):
        self.assertEqual(len(discussion.QUESTIONS), 20)
        self.assertEqual(set(TOPICS), set(discussion.QUESTIONS))
        for test_id in TOPICS:
            variants = set()
            for first in (0, 6):
                for second in range(11):
                    rows = discussion.suggestions(test_id, result(first, second))
                    self.assertEqual(len(rows), 3)
                    self.assertEqual(len(set(rows)), 3)
                    self.assertTrue(all(q.endswith("?") and len(q) < 90 for q in rows))
                    self.assertFalse(set(rows) & set(discussion.GENERAL))
                    variants.add(tuple(rows))
            self.assertEqual(len(variants), 4, test_id)

    def test_only_stand_and_no_invented_scores(self):
        for host, database in (("db", "theabc_preview"), ("test-db", "theabc")):
            with patch.object(discussion, "settings", SimpleNamespace(POSTGRES_HOST=host, POSTGRES_DB=database)):
                self.assertEqual(discussion.discussion_fields(5, result(0, 6), 15), {})
        with patch.object(discussion, "settings", SimpleNamespace(POSTGRES_HOST="test-db", POSTGRES_DB="theabc_preview")):
            self.assertEqual(discussion.discussion_fields(5, None, 15), {
                "discussion": {"progress_id": 15, "questions": list(discussion.GENERAL)},
            })

    async def test_diary_links_only_to_the_chosen_attempt(self):
        progress = SimpleNamespace(id=11, value=607, hardcode_value=None)
        matched = result(6, 6)
        question = discussion.suggestions(5, matched)[0]
        focus = {"test_id": 5, "progress_id": 11}
        with patch.object(discussion, "enabled", return_value=True):
            for q in (None, question):
                db = AsyncMock()
                db.scalar.side_effect = [progress, matched]
                linked = await checked_focus(db, 23, {**focus, "question": q})
                self.assertEqual(linked, {**focus, "question": q} if q else focus)
            for change in ({"progress_id": 10}, {"question": "Чужой вопрос?"}):
                db = AsyncMock()
                db.scalar.side_effect = [progress, matched]
                with self.assertRaises(HTTPException):
                    await checked_focus(db, 23, {**focus, **change})
