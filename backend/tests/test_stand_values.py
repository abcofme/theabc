import unittest
from datetime import date

from fastapi import HTTPException
from pydantic import ValidationError

from backend.api.routers.values import Comparison, ValuesRequest, comparison_report as build_report


class StandValuesTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            dict(id=1, version='a', date=date(2027, 1, 1), event='Созвон с клиентом', value='Порядок', topic='Работа'),
            dict(id=2, version='b', date=date(2027, 1, 2), event='Переезд в офис', value='Время', topic='Работа'),
        ]
        self.pair = Comparison(first={'id': 2, 'version': 'b'}, second={'id': 1, 'version': 'a'})

    def test_equal_title_is_insufficient(self):
        report = build_report(self.rows)
        self.assertNotIn('Разные приоритеты', report)
        self.assertNotIn('Одна ситуация', report)
        self.assertIn('Что сравнить', report)
        self.assertIn('Переезд в офис', report)
        self.assertEqual(ValuesRequest(period='week', report_type='values').comparisons, [])

    def test_confirmed_pairs_can_cross_topics_and_follow_time(self):
        self.rows[1]['topic'] = 'Дом'
        report = build_report(self.rows, [self.pair])
        self.assertIn('Разные приоритеты', report)
        self.assertLess(report.index('Созвон'), report.index('Переезд'))
        self.rows[1]['value'] = ' порядок! '
        self.assertIn('Приоритет совпал', build_report(self.rows, [self.pair]))
        self.rows[1]['event'] = '[текст](https://example.org)'
        self.assertNotIn('[текст](', build_report(self.rows, [self.pair]))

    def test_unknown_stale_removed_and_duplicate(self):
        for rows in [self.rows[:1], [self.rows[0], {**self.rows[1], 'version': 'c'}],
                     [self.rows[0], {**self.rows[1], 'value': ''}]]:
            with self.assertRaises(HTTPException) as error:
                build_report(rows, [self.pair])
            self.assertEqual(error.exception.status_code, 409)
        for pairs in [[self.pair, self.pair], [Comparison(first=self.pair.first, second=self.pair.first)]]:
            with self.assertRaises(HTTPException) as error:
                build_report(self.rows, pairs)
            self.assertEqual(error.exception.status_code, 422)
        with self.assertRaises(ValidationError):
            ValuesRequest(period='week', report_type='values', comparisons=[self.pair] * 9)
