import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOPICS, candidates, entryText, forgetEntry, markEntry, nextForGoal,
  otherDays, readMemory, writeMemory,
} from '../src/features/diary/memory.js';
import { reportConclusion } from '../src/features/reports/reportHelpers.js';

const first = { id: 11, date: '2026-12-19', event: 'Личная запись', reaction: 'Реакция', addition: 'Итог' };
const second = { id: 12, date: '2026-12-21', event: 'Следующая запись' };
const sameDay = { ...second, id: 13 };
const latest = { id: 14, date: '2026-12-22', event: 'Ещё запись' };

test('У каждой темы есть пример, вопрос, отчёт и проверка действия', () => {
  assert.deepEqual(Object.keys(TOPICS).sort(), ['competence', 'effective_reactions', 'energy', 'repeating_events']);
  for (const topic of Object.values(TOPICS)) {
    assert.ok(topic.question && topic.promise && topic.followUp && topic.action && topic.test.id);
    assert.ok(topic.demo.options[topic.demo.answer]);
    assert.equal(topic.demo.quotes.length, 2);
    if (topic.labels) assert.equal(topic.labels.length, topic.choices.length);
  }
});

test('Выбор из недели и открытого дня исключает кризисный ответ, служебные поля и пустые записи', () => {
  const old = { ...first, date: '2026-10-10', id: 1 };
  const entries = [first, second, old, latest, sameDay, { ...latest, id: 15, portrait_match_score: -1 },
    { ...latest, id: 16, event: ' ', portrait_match_explanation: 'Не текст пользователя' }];
  const select = day => candidates(entries, '2026-12-16', latest.date, day).map(e => e.id);
  assert.deepEqual(select(latest.date), [14, 13, 12, 11]);
  assert.deepEqual(select(old.date), [1, 14, 13, 12, 11]);
  assert.equal(entryText(first), 'Личная запись\nРеакция\nИтог');
});

test('У пары разные даты, в следующую игру не попадает та же пара в обратном порядке', () => {
  let marks = markEntry([], first, 1);
  marks = markEntry(marks, second, 2);
  assert.deepEqual(otherDays([first, second, sameDay, latest], marks), [latest]);
  marks = markEntry(marks, sameDay, 0);
  assert.deepEqual(marks.map(m => m.id), [11, 13]);
  assert.deepEqual(markEntry(marks, latest, 1).map(m => m.id), [13, 14]);
  assert.deepEqual(forgetEntry({ energy: marks, competence: [marks[0]] }, 11), { energy: [marks[1]] });
});

test('Проверка цели ждёт новую запись, не возвращает отвергнутые случаи и прошлые даты', () => {
  const entries = [latest, sameDay, second, { ...first, id: 15 }];
  const goal = { since: second.date, after: 12 };
  assert.equal(nextForGoal(entries, goal), latest);
  assert.equal(nextForGoal(entries, { ...goal, skipped: [14] }), sameDay);
  assert.equal(nextForGoal(entries, { ...goal, skipped: [14, 13] }), undefined);
});

test('Игра привязана к владельцу, не хранит текст записей и переносит повреждённые данные', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, val) => store.set(key, val) };
  try {
    const state = readMemory(1);
    state.pairs.energy = markEntry([], first, 0);
    state.pairs.energy[0].seen = true;
    state.pairs.invalid = [first];
    state.pairs.competence = [null, { ...first, choice: 99 }];
    const clean = { ...state, pairs: { energy: state.pairs.energy } };
    assert.equal(writeMemory(1, clean), true);
    assert.ok(![...store.values()].join('').includes(first.event));
    assert.deepEqual(readMemory(1), clean);
    assert.deepEqual(readMemory(2).pairs, {});
    assert.equal(writeMemory(null, clean), false);
    writeMemory(1, state);
    assert.deepEqual(readMemory(1), clean);
    store.set([...store.keys()][0], '{');
    assert.deepEqual(readMemory(1).pairs, {});
    delete globalThis.localStorage;
    assert.equal(writeMemory(1, state), false);
    assert.deepEqual(readMemory(1).pairs, {});
  } finally { delete globalThis.localStorage; }
});

test('План использует только явно обозначенный вывод из открытого отчёта', () => {
  assert.equal(reportConclusion('## Мои реакции\n\nДетали.\n\n## Краткий вывод\n\n**Итог** про паузу.'), 'Итог про паузу.');
  assert.equal(reportConclusion('3. **Краткий вывод**\nПодробнее.'), 'Подробнее.');
  assert.equal(reportConclusion('Без заголовка.'), '');
  assert.equal(reportConclusion(null), '');
});
