import test from 'node:test';
import assert from 'node:assert/strict';
import { depths, matchConversation, messageFor, pickConversation } from '../src/features/reports/compat/conversationDeck.js';
import { themes } from '../src/features/diary/picker.js';
import { selection } from '../src/features/quest/quiz.js';

test('Карточки учитывают прямо выбранную цель даже при противоречивых ответах', () => {
  for (const theme of themes) {
    const tests = theme.ids.map(id => ({ id }));
    for (const target of theme.ids) {
      const { history } = selection(theme, [0, 0, 0, 0, target], tests);
      assert.equal(matchConversation(theme, history, tests, 'Я устала').best.id, target);
    }
  }
});

test('При пропуске вопросов подсказка опирается на черновик', () => {
  const theme = themes[0];
  const tests = theme.ids.map(id => ({ id }));
  const { history } = selection(theme, [-1, -1, -1, -1, -1], tests);
  assert.equal(matchConversation(theme, history, tests, 'Не могу сделать выбор').best.id, 19);
  assert.equal(matchConversation(theme, history, tests, 'У меня низкая самооценка', { quest: { hint: 8 } }).best.id, 8);
});

test('Старые шкалы не меняют глубину разговора', () => {
  const tests = [{ id: 11, passed: true }];
  const compatibility = 'Поддержка';
  for (const quest of [{}, { before: 5 }, { after: 5 }, { tension: 5 }]) {
    const journey = { quest };
    assert.equal(pickConversation({ journey }).suggested, 0);
    assert.equal(pickConversation({ journey, tests }).suggested, 1);
    assert.equal(pickConversation({ journey, tests, compatibility }).suggested, 2);
  }
});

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

test('Во всех карточках приглашение, вопрос и одна подпись со ссылкой составляют одно сообщение', () => {
  const { ranked } = pickConversation({});
  const personal = ranked.find(deck => deck.art === 'everyday');
  assert.equal(messageFor(personal, 1), [
    'Хочешь обсудить кое-что личное?',
    'Как нам сказать друг другу «хочу побыть в одиночестве», чтобы никто не обиделся?',
    'Отправлено из «Азбуки Я»\nhttps://abcofme.ru/',
  ].join('\n\n'));
  for (const deck of ranked) {
    depths.forEach((_, depth) => {
      const text = messageFor(deck, depth);
      assert.equal(text.split('Отправлено из').length, 2);
      assert.deepEqual(text.match(/https?:\/\/\S+/g), ['https://abcofme.ru/']);
      assert.ok(text.endsWith(deck.questions[depth] + '\n\nОтправлено из «Азбуки Я»\nhttps://abcofme.ru/'));
    });
  }
});

test('Исходные темы без данных и запасной выбор по последнему интересу', () => {
  assert.equal(pickConversation({}).ranked[0].title, 'Как быть рядом');
  assert.equal(pickConversation({
    tests: [{ id: 9, passed: true }, { id: 13, passed: false }, { id: 20, passed: true }],
    journey: { topic: 'Об отношениях', testId: 13 },
  }).result.id, 20);
});
