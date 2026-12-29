"""Приоритеты из дневника в тестовой версии."""
import unittest
from datetime import datetime

from fastapi import HTTPException

from backend.database.models import DiaryEntry
from backend.api.routers.values import build_report, describe


class ValuesTests(unittest.TestCase):
    def entry(self, text, journey=None):
        return DiaryEntry(id=1, event=text, updated_at=datetime(2026, 12, 21), date=datetime(2026, 12, 21).date(),
                          reaction='', journey=journey)

    def test_only_direct_answers_and_explicit_statements(self):
        for text in ['Встреча с подругой.', 'Что для меня важнее всего?', 'Мне не важно время.']:
            self.assertFalse(describe(self.entry(text))['value'])
        row = describe(self.entry('Коллега попросил помочь. Мне важнее всего поддержка.'))
        self.assertEqual(row['value'], 'поддержка')
        self.assertEqual(row['topic'], 'Просьба')
        self.assertTrue(row['automatic'])
        direct = self.entry('Свобода', {'dialogue': 'Какие планы, какие были приоритеты?'})
        self.assertEqual(describe(direct)['value'], 'Свобода')

    def test_user_can_override_and_exclude_a_phrase(self):
        row = self.entry('Мне важно успеть.', {'priority': {'value': 'Отдых', 'topic': 'Поездка'}})
        self.assertEqual(describe(row)['value'], 'Отдых')
        row.journey['priority']['value'] = ''
        self.assertFalse(describe(row)['value'])
        with self.assertRaises(HTTPException):
            build_report([describe(row)])

    def test_comparisons_require_a_shared_topic_and_distinct_priorities(self):
        a = describe(self.entry('Коллега попросил помочь. Мой приоритет — поддержка.'))
        b = describe(self.entry('Попросили проверить график. Для меня важно время с семьёй.'))
        c = describe(self.entry('Сегодня на работе был созвон. Мне важна Поддержка.'))
        self.assertIn('Пока нет разных ответов', build_report([b, c]))
        text = build_report([a, b, c])
        self.assertIn('разные приоритеты', text)
        self.assertIn('«поддержка» — 2', text)
        self.assertIn('время с семьёй', text)

    def test_no_active_markdown_in_quoted_entries(self):
        row = describe(self.entry('Мне важно [нажать](https://example.org)!'))
        self.assertNotIn('[нажать](', build_report([row]))
