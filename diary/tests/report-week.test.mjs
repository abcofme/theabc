import test from 'node:test';
import assert from 'node:assert/strict';
import { weekProgress, entriesLabel } from '../src/features/diary/reportWeek.js';

const today = '2027-01-03';
const entries = [
  { id: 1, date: '2026-12-27' },
  { id: 2, date: '2026-12-28', journey: { step: 'Отдохнуть' } },
  { id: 3, date: today },
  { id: 4, date: today, journey: { step: 'Поговорить', outcome: 'Без перемен' } },
  { id: 5, date: '2027-01-04' },
];

test('Огонёк учитывает только последние семь дат, в том числе через границу года', () => {
  const { week, start, outcomes, remaining } = weekProgress(entries, today);
  assert.equal(start, '2026-12-28');
  assert.deepEqual(week.map(e => e.id), [4, 3, 2]);
  assert.deepEqual(outcomes.map(e => e.id), [4]);
  assert.equal(remaining, 2);
  assert.deepEqual(weekProgress(entries, '2027-01-10').outcomes, []);
});

test('Каждый исход даёт одну звезду без дополнительной записи, отказ и ожидание не дают звёзд', () => {
  for (const outcome of ['Стало легче', 'Без перемен', 'Стало труднее', null]) {
    const event = { date: today, journey: { step: 'Прогуляться', outcome } };
    const { outcomes, remaining } = weekProgress([event, { date: today, journey: { reviewed: true } }], today);
    assert.equal(outcomes.length, outcome ? 1 : 0);
    assert.equal(remaining, 3);
  }
});

test('После пяти записей сохраняется полный счёт без отрицательного остатка', () => {
  const items = Array.from({ length: 8 }, (_, id) => ({ id, date: today }));
  assert.equal(weekProgress([], today).remaining, 5);
  assert.equal(weekProgress(items.slice(0, 5), today).remaining, 0);
  assert.equal(weekProgress(items, today).remaining, 0);
  assert.equal(weekProgress(items, today).week.length, 8);
  assert.equal(entriesLabel(21), '21 запись');
  assert.equal(entriesLabel(14), '14 записей');
  assert.equal(entriesLabel(4), '4 записи');
});
