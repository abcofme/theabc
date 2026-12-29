import test from 'node:test';
import assert from 'node:assert/strict';
import { weekProgress, entriesLabel, weekRange, groupWeekDays, starsLabel } from '../src/features/diary/reportWeek.js';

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

test('Период недели различает смену месяца и года, в одном месяце не дублирует название', () => {
  assert.equal(weekRange('2026-12-23', '2026-12-29'), '23–29 декабря');
  assert.equal(weekRange('2026-12-28', today), '28 дек.–3 янв.');
  assert.equal(weekRange('2028-02-29', '2028-03-06'), '29 фев.–6 мар.');
});

test('Обзор группирует события по датам и сохраняет все записи в обратном порядке', () => {
  const { week } = weekProgress(entries, today);
  const days = groupWeekDays(week);
  assert.deepEqual(days.map(d => d.date), [today, '2026-12-28']);
  assert.deepEqual(days.map(d => d.entries.map(e => e.id)), [[4, 3], [2]]);
  assert.deepEqual(groupWeekDays([]), []);
  const busy = Array.from({ length: 8 }, (_, id) => ({ id, date: today }));
  assert.deepEqual(groupWeekDays(weekProgress(busy, today).week)[0].entries.map(e => e.id), [7, 6, 5, 4, 3, 2, 1, 0]);
});

test('Звёзды за попытки склоняются по количеству', () => {
  assert.deepEqual([1, 2, 5, 11, 21].map(starsLabel), ['1 звезда', '2 звезды', '5 звёзд', '11 звёзд', '21 звезда']);
});
