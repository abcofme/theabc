import test from 'node:test';
import assert from 'node:assert/strict';
import { depths, messageFor, pickConversation } from '../src/features/reports/compat/conversationDeck.js';
import { themes } from '../src/features/diary/picker.js';

test('Для каждого теста можно выбрать все три глубины, даже без портрета друга', () => {
  for (const theme of themes) {
    for (const testId of theme.ids) {
      const { ranked } = pickConversation({ journey: { testId } });
      assert.ok(ranked[0].tests.includes(testId));
      assert.equal(new Set(ranked.flatMap(card => depths.map((_, depth) => messageFor(card, depth)))).size, 15);
    }
  }
});

test('Карточки реагируют на результат и текст совместимости, но не выдают данные в сообщении', () => {
  const tests = [{ id: 8, passed: true }, { id: 11, passed: true, result_text: 'Ира', diary_questions: ['Секрет'] }];
  const journey = { topic: 'Об отношениях', testId: 11, goal: 'Аня' };
  const { ranked, result } = pickConversation({ tests, journey, compatibility: '## Общие цели\nМы часто спорим. Ссора, обида и разногласия.' });
  assert.equal(result.id, 11);
  assert.equal(ranked[0].title, 'Когда мы спорим');
  for (const deck of ranked) {
    depths.forEach((_, depth) => {
      const message = messageFor(deck, depth);
      assert.doesNotMatch(message, /Аня|Ира|Секрет|Мы часто спорим/);
      assert.match(message, /\?/);
    });
  }
  assert.equal(pickConversation({ tests, journey, compatibility: '## Общие цели' }).ranked[0].title, 'Как быть рядом');
  assert.equal(pickConversation({ tests: [{ id: 8, passed: true, result_text: 'усталость и перегруз, отдых и пауза' }] }).ranked[0].title, 'Время для себя');
});

test('Исходные темы без данных и запасной выбор по последнему интересу', () => {
  assert.equal(pickConversation({}).ranked[0].title, 'Как быть рядом');
  assert.equal(pickConversation({
    tests: [{ id: 9, passed: true }, { id: 13, passed: false }, { id: 20, passed: true }],
    journey: { topic: 'Об отношениях', testId: 13 },
  }).result.id, 20);
});
