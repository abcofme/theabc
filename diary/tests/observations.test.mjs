import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyMark, insight, levels, nightPairs, recentDays } from '../src/features/path/observations.js';

test('заголовок и график открывают последнюю отметку, включая утро и паузу в один день', () => {
  const marks = { sleep: 4, before: 5, after: 3 };
  assert.deepEqual(dailyMark(), { metric: 'sleep', hint: 'Сон и состояние' });
  assert.deepEqual(dailyMark({ after: 3 }), dailyMark());
  assert.deepEqual(dailyMark(marks), { metric: 'after', hint: 'Напряжение 5 → 3' });
  assert.deepEqual(dailyMark({ ...marks, lastMark: 'after' }), dailyMark(marks));
  assert.deepEqual(dailyMark({ ...marks, lastMark: 'sleep' }), { metric: 'sleep', hint: 'Сон · 4 из 5' });
});

test('недельный дневник сохраняет пропуски, порядок и границу года', () => {
  const days = recentDays({ '2026-12-30': { energy: 4 } }, '2027-01-02');
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { day: '2026-12-27' });
  assert.equal(days[3].energy, 4);
  assert.equal(days[6].day, '2027-01-02');
});

test('сравнение ночей учитывает только следующее утро и исключает отсутствующие измерения', () => {
  assert.deepEqual(nightPairs({}, '2027-01-02'), { all: null, paired: null, count: 0 });
  const result = nightPairs({
    '2026-11-30': { night: true, sleep: 1 },
    '2026-12-30': { sleep: 2 },
    '2026-12-31': { night: true, sleep: 0 },
    '2027-01-01': { sleep: 5 },
    '2027-01-02': { night: true, sleep: 2 },
    '2027-01-03': { sleep: 1 },
  }, '2027-01-02');
  assert.deepEqual(result, { all: 3, paired: 5, count: 1 });
});

test('уровни различают запись, результат шага и готовый отчёт', () => {
  assert.deepEqual(levels({}, []), [false, false, false, false, false]);
  assert.deepEqual(levels({ passed_tests: 1 }, [{ journey: { outcome: 'same' } }]), [true,true,true,false,false]);
  assert.deepEqual(levels({}, Array(5).fill({}), true), [false,true,true,true,false]);
  assert.deepEqual(levels({ intro: { has_report: true, has_entry: true } }, []), [false,true,false,true,true]);
});

test('если результат нейтральный или напряжение выросло, дневник не сообщает об улучшении', () => {
  assert.equal(insight(0, 5), '');
  assert.match(insight(4,4), /той же/);
  assert.match(insight(3,5), /выше/);
  assert.match(insight(5,2), /спокойнее/);
});
