import test from 'node:test';
import assert from 'node:assert/strict';
import { addAttempt, standAttempts, standSteps } from '../src/features/diary/standAttempts.js';

const day = '2026-12-29';
const entry = { id: 17, date: day, addition: 'Мой шаг — Отдохнуть. После попытки — без перемен.' };
const local = { day, action: 'Сделать паузу', outcome: 'Стало легче' };
const linked = { ...local, entryId: entry.id, action: 'Отдохнуть', outcome: 'Без перемен' };
const completed = { id: 24, date: day, journey: { step: 'Задать вопрос', outcome: 'Стало труднее' } };

test('два разных шага за день сохраняются для сравнения и дают две звезды даже после повтора', () => {
  const next = { ...local, concern: 2, entryId: 31 };
  const attempts = addAttempt({ ...linked, concern: 2 }, next);
  const repeated = addAttempt({ ...next, attempts }, next);
  const steps = standSteps([{ day, attempts: repeated, ...next }]);
  assert.deepEqual(steps.map(row => row.entryId), [31, 17]);
  assert.equal(standAttempts({ week: [entry], outcomes: [], steps }).count, 2);
  assert.equal(standSteps([{ ...local, attempts }]).length, 3);
});

test('запись с итогом пути, шаг из ответа дневника и обычный шаг дают по звезде', () => {
  const { count, rows } = standAttempts({ week: [entry, completed], outcomes: [completed], steps: [linked, local] });
  assert.equal(count, 3);
  assert.equal(rows[0].entry, entry);
  assert.equal(rows[1], local);
});

test('повторный итог той же записи или того же локального дня не удваивает звезду', () => {
  const { count, rows } = standAttempts({ week: [entry, completed], outcomes: [completed],
    steps: [linked, { ...linked, day: '2026-12-28' }, { ...linked, entryId: completed.id }, local, local] });
  assert.equal(count, 3);
  assert.equal(rows.length, 2);
});

test('недоступная запись остаётся отмеченной, незавершённый шаг звезды не даёт', () => {
  const { count, rows } = standAttempts({ week: [], outcomes: [], steps: [linked, { ...local, outcome: null }] });
  assert.equal(count, 1);
  assert.equal(rows[0].entry, undefined);
  assert.equal(rows[0].entryId, linked.entryId);
});

test('число попыток не ограничено пятью делениями шкалы недели', () => {
  const steps = Array.from({ length: 7 }, (_, index) => ({ ...local, day: '2026-12-' + (29 - index) }));
  assert.equal(standAttempts({ week: [], outcomes: [], steps }).count, 7);
});
