import test from 'node:test';
import assert from 'node:assert/strict';
import { sleepAndSteps } from '../src/features/reports/sleepWeek.js';
import { nextActions, addAttempt } from '../src/features/diary/standAttempts.js';
import { ideas, morningReturn } from '../src/features/path/observations.js';

const today = '2027-01-07';
const step = { action: ideas[0][1], concern: 0, outcome: 'Без перемен', entryId: 5 };

test('в пустой неделе нет ни попыток, ни оценок, ни выдуманных нулей', () => {
  const data = sleepAndSteps(undefined, today);
  assert.deepEqual(data.history, []);
  assert.deepEqual(data.topics, []);
});

test('история скрывает прежние баллы, сохраняя события и исходные данные', () => {
  const log = { [today]: { sleep: 2, energy: 1, contact: 3, before: 2, after: 4, clarity: 3 } };
  const old = structuredClone(log);
  assert.deepEqual(sleepAndSteps(log, today).history, []);
  assert.deepEqual(log, old);
  log[today].morning = 'Помню сон';
  assert.deepEqual(sleepAndSteps(log, today).history, [{ day: today, morning: 'Помню сон', evening: null }]);
});

test('шаги по одной теме видны вместе даже в один день, повтор одной записи не удваивает итог', () => {
  const later = { ...step, action: ideas[0][2], outcome: 'Стало легче', entryId: 6 };
  const data = sleepAndSteps({
    '2027-01-02': { ...step, entryId: 3, outcome: 'Стало труднее' },
    '2027-01-04': { ...step, outcome: 'Стало легче' },
    '2027-01-06': { ...step, entryId: null, concern: 0, action: ideas[1][1] },
    [today]: { ...later, attempts: [later, step] },
  }, today);
  assert.deepEqual(data.topics.map(topic => topic.concern), [0, 1]);
  assert.deepEqual(data.topics[0].actions, [
    [later.action, [{ day: today, outcome: 'Стало легче' }]],
    [step.action, [{ day: today, outcome: 'Без перемен' }, { day: '2027-01-02', outcome: 'Стало труднее' }]],
  ]);
});

test('Сравнение включает задания дневника, не удваивает сохранённый локально шаг и пропускает чужие периоды', () => {
  const current = { id: 7, date: today, journey: { step: 'Открыть окно', outcome: 'Стало легче', concern: 0 } };
  const done = { id: 5, date: today, journey: { step: step.action, outcome: 'Стало труднее', concern: 0 } };
  const data = sleepAndSteps({ [today]: step }, today, [
    current, done, { ...current, id: 8, date: '2026-12-31' }, { ...current, id: 9, portrait_match_score: -2 },
    { ...current, id: 12, journey: { step: 'Пока думаю' } },
  ]);
  assert.equal(data.topics.length, 1);
  assert.deepEqual(data.topics[0].actions, [
    ['Открыть окно', [{ day: today, outcome: 'Стало легче', source: 'Дневник' }]],
    [step.action, [{ day: today, outcome: 'Стало труднее', source: 'Дневник' }]],
  ]);
});

test('Вчерашняя разгрузка показывается до заметки об утре, даже при смене года и задания', () => {
  const log = { '2026-12-31': { night: true, nightAction: 'Отложить почту', action: 'Другое дело' } };
  const next = '2027-01-01';
  assert.match(morningReturn(log, next, null, [], 10), /Отложить почту/);
  log[next] = { morning: 'Мне приснился берег' };
  assert.equal(morningReturn(log, next, null, [], 10), null);
  assert.equal(morningReturn({}, next, null, [], 10), null);
});

test('сравнение использует дату итога, потом попытки, потом локальной отметки и только затем записи', () => {
  const entry = { id: 5, date: '2026-12-31', journey: { step: step.action, outcome: step.outcome, attempted_on: '2027-01-03', finished_on: '2027-01-04' } };
  const log = { '2027-01-02': step };
  const date = () => sleepAndSteps(log, today, [entry]).topics[0]?.actions[0][1].map(row => row.day);
  assert.deepEqual(date(), ['2027-01-04']);
  entry.journey.finished_on = '2026-12-31';
  assert.equal(date(), undefined);
  delete entry.journey.finished_on;
  assert.deepEqual(date(), ['2027-01-03']);
  delete entry.journey.attempted_on;
  assert.deepEqual(date(), ['2027-01-02']);
  delete log['2027-01-02'];
  assert.equal(date(), undefined);
  entry.date = today;
  assert.deepEqual(date(), [today]);
});

test('несколько самостоятельных попыток за день остаются в истории даже для одного действия', () => {
  const first = { ...step, entryId: null, outcome: nextActions[0] };
  const second = { ...first, outcome: nextActions[1] };
  const row = { attempts: addAttempt({}, first) };
  row.attempts = addAttempt(row, second);
  const data = sleepAndSteps({ [today]: row }, today);
  assert.deepEqual(data.topics[0].actions, [
    [step.action, [{ day: today, outcome: second.outcome }, { day: today, outcome: first.outcome }]],
  ]);
});
