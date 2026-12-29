import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subjects, themes } from '../src/features/diary/picker.js';
import { preview, readQuiz, saveQuiz, selection, suggestedTopic } from '../src/features/quest/quiz.js';

const catalog = Object.keys(subjects).map(id => ({ id: Number(id), passed: id === '21' }));

test('сон и упадок сил ведут к теме об усталости, стресс — к теме с тестом на стресс', () => {
  for (const concern of [1, 2]) assert.equal(themes[suggestedTopic(concern)].name, 'Об усталости');
  assert.ok(themes[suggestedTopic(0)].ids.includes(5));
  assert.equal(themes[suggestedTopic(3)].name, 'О себе');
});

test('продолжение подбора привязано к профилю, циклу и исходной теме', t => {
  const values = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
  } });
  const state = { topic: 2, answers: [2, 1, -1, 0, 21], selectedId: 21 };
  saveQuiz(-18, 'first', 1, state);
  assert.deepEqual(readQuiz(-18, 'first', 1), state);
  assert.equal(readQuiz(-19, 'first', 1).topic, null);
  assert.equal(readQuiz(-18, 'second', 1).topic, null);
  assert.equal(readQuiz(-18, 'first', 2).topic, null);
  values.set(values.keys().next().value, '{');
  assert.equal(readQuiz(-18, 'first', 1).topic, null);
});

test('восстановление пяти вопросов сохраняет выбор цели по ID и уже пройденный тест', () => {
  const theme = themes[2];
  const answers = [];
  for (let i = 0; i < 4; i++) {
    const { question } = selection(theme, answers, catalog);
    answers.push(question.options.findIndex(o => o.ids.includes(21)));
  }
  const { ranked, unclear, history } = selection(theme, [...answers, 21], catalog);
  assert.equal(new Set(history.map(h => h.question.title)).size, 5);
  assert.equal(unclear, false);
  assert.equal(ranked[0].id, 21);
  assert.ok(ranked[0].test.passed);
  const reduced = catalog.filter(t => t.id !== 21);
  assert.ok(selection(theme, [...answers, 21], reduced).question.final);
  assert.ok(selection(theme, [-1,-1,-1,-1,-1], catalog).unclear);
  assert.equal(selection(theme, [0, 100], catalog).history.length, 1);
});

test('превью берёт фразу из результата, убирает оформление и ограничивает длину', () => {
  assert.equal(preview('## Твой результат\n\n## Темп\n\n**Тебе** помогает пауза. Остальное — внутри.'), 'Тебе помогает пауза.');
  assert.equal(preview('[Подробнее](https://example.com) о себе.'), 'Подробнее о себе.');
  assert.ok(preview('Иногда '.repeat(60)).length <= 155);
});
