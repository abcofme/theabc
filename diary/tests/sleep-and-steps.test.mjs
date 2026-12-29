import test from 'node:test';
import assert from 'node:assert/strict';
import { sleepAndSteps } from '../src/features/reports/sleepWeek.js';
import { ideas, morningReturn, sleepSummary } from '../src/features/path/observations.js';

const today = '2027-01-07';
const step = { action: ideas[0][1], concern: 0, outcome: 'Без перемен', entryId: 5 };

test('в пустой неделе нет ни попыток, ни оценок, ни выдуманных нулей', () => {
  const data = sleepAndSteps(undefined, today);
  assert.deepEqual(data.activity, Array(7).fill(false));
  assert.deepEqual(data.topics, []);
  assert.deepEqual(data.tension, []);
  assert.ok(data.scores.every(row => row.all === null && row.paired === null));
});

test('только следующее утро относится к вечеру, даже на стыке недель и лет', () => {
  const data = sleepAndSteps({
    '2026-12-31': { night: true, sleep: 2, ...step },
    '2027-01-01': { sleep: 5, energy: 1, contact: 3 },
    '2027-01-02': { night: true, sleep: 2, clarity: 4 },
    '2027-01-03': { sleep: 0, clarity: 1, contact: 2 },
    '2027-01-05': { night: true },
    '2027-01-06': { sleep: 3, contact: 3, energy: 4, clarity: 7 },
    '2027-01-08': { sleep: 4 },
  }, today);
  assert.equal(data.paired, 2);
  assert.equal(data.mornings, 3);
  assert.equal(data.start, '2027-01-01');
  assert.deepEqual(data.activity, [true, true, false, false, false, true, false]);
  assert.deepEqual(data.topics, []);
  assert.deepEqual(data.scores.map(({key, all, paired}) => [key, all, paired]), [
    ['sleep', 3.3, 4], ['energy', 2.5, 2.5], ['clarity', 4, null], ['contact', 3, 3],
  ]);
});

test('напряжение сопоставляется в пределах одной даты, учитывает и рост, и отсутствие перемен', () => {
  const data = sleepAndSteps({
    '2027-01-01': { before: 3, after: 3 },
    '2027-01-02': { before: 3 },
    '2027-01-03': { after: 2 },
    '2027-01-04': { before: 8, after: 4 },
    [today]: { sleep: 5, before: 1, after: 4 },
  }, today);
  assert.deepEqual(data.tension.map(row => [row.day, row.before, row.after]),
    [[today, 1, 4], ['2027-01-01', 3, 3]]);
  assert.equal(data.activity.filter(Boolean).length, 2);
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
  assert.equal(data.activity.filter(Boolean).length, 3);
});

test('В сравнении утр каждая оценка относится к одной группе, пропуски не занижают среднюю', () => {
  const data = sleepAndSteps({
    '2026-12-31': { night: true }, '2027-01-01': { sleep: 5, contact: 2 },
    '2027-01-02': { sleep: 1, energy: 1 }, '2027-01-03': { sleep: 3, contact: 5 },
  }, today);
  assert.equal(data.paired, 1);
  assert.equal(data.unpaired, 2);
  assert.deepEqual(data.scores.map(r => [r.paired, r.pairedCount, r.unpaired, r.unpairedCount]),
    [[5, 1, 2, 2], [null, 0, 1, 1], [null, 0, null, 0], [2, 1, 5, 1]]);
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

test('Вчерашняя разгрузка показывается до оценки сна, даже при смене года и задания', () => {
  const log = { '2026-12-31': { night: true, nightAction: 'Отложить почту', action: 'Другое дело' } };
  const next = '2027-01-01';
  assert.match(morningReturn(log, next, null, [], 10), /Отложить почту/);
  log[next] = { sleep: 5 };
  assert.equal(morningReturn(log, next, null, [], 10), null);
  assert.match(sleepSummary(log, next), /5 из 5 \(1\)/);
  assert.match(sleepSummary(log, next), /Без отметки о разгрузке — нет отметок/);
  assert.equal(morningReturn({}, next, null, [], 10), null);
});
