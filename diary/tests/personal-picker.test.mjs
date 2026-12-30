import test from 'node:test';
import assert from 'node:assert/strict';
import { subjects, themes } from '../src/features/diary/picker.js';
import { clarify, fitRequest, recentSignals, signals } from '../src/features/diary/testFit.js';
import { dismissTest, discussTest, testContext } from '../src/features/diary/modes/chatTests.js';
import { answered, asEntry, beginMessage, edit, requestFor, resume, storySource } from '../src/features/diary/modes/conversation.js';

const catalog = Object.keys(subjects).map(Number).map(id => ({ id, passed: id === 5 || id === 19 }));
const entries = ['Нет сил', 'Устаю каждый день', 'Ссорюсь с мужем'].map((event, id) => ({
  event, id, date: '2026-12-30', portrait_match_explanation: 'У тебя стресс.',
}));
const recent = recentSignals(entries);

test('Все 20 предметов подбора доступны напрямую, независимо от предыдущих записей', () => {
  const cases = {
    2: 'Трудно знакомиться', 3: 'Какое первое впечатление я произвожу?', 4: 'Кем работать?',
    5: 'Хочу разобраться в стрессе', 6: 'Почему я так быстро устаю?', 8: 'Хромает самооценка',
    9: 'Доволен жизнью?', 10: 'Личные границы', 11: 'Не умею слушать', 12: 'Моя роль в команде',
    13: 'Ссоры по мелочам', 14: 'Перепады настроения', 15: 'Боюсь выступать', 16: 'Моё любимое занятие',
    17: 'Карьера', 18: 'Пропал интерес к работе', 19: 'Трудно принимать решения', 20: 'Чужие эмоции',
    21: 'Не могу отказать', 27: 'Надо постоянно переключаться',
  };
  assert.deepEqual(Object.keys(cases), Object.keys(subjects));
  for (const [id, text] of Object.entries(cases)) assert.equal(fitRequest(text, catalog, recent).test?.id, +id, text);
  assert.equal(fitRequest('Я устаю, но хочу понять реакцию на стресс', catalog, recent).test.passed, true);
});

test('Запрос важнее записей, пропуски и неоднозначность ведут к уточнению', () => {
  assert.deepEqual(signals('Не про стресс, а про самооценку'), [8]);
  assert.deepEqual(fitRequest('Не спится', catalog, recent), {});
  assert.deepEqual(fitRequest('Стресс', catalog.filter(t => t.id !== 5), recent), {});
  assert.equal(fitRequest('', catalog, recent).test.id, 6);
  assert.equal(recent.has(5), false);
  assert.deepEqual(fitRequest('Стресс и усталость', catalog, recent).choices.map(t => t.id), [6, 5]);
  assert.deepEqual(fitRequest('', catalog, new Map()), {});
});

test('Уточняем только пока осталось несколько целей, не выбираем за человека', () => {
  const covered = new Set();
  function walk(topic, history, ids) {
    const { test, choices, question, options } = clarify(topic, history, catalog, recent);
    if (question) {
      assert.ok(history.length < 2 && options.length >= 2);
      assert.ok(!history.some(h => h.question === question));
      walk(topic, [...history, { question, index: -1 }], ids);
      for (const { index, ids: matches } of options) {
        walk(topic, [...history, { question, index }], ids.filter(id => matches.includes(id)));
      }
    } else {
      const shown = test ? [test.id] : choices.map(t => t.id);
      if (test) assert.equal(ids.length, 1);
      assert.deepEqual(new Set(shown), new Set(ids));
      for (const id of shown) covered.add(id);
    }
  }
  themes.forEach(({ ids }, topic) => walk(topic, [], ids));
  assert.equal(covered.size, catalog.length);
});

test('Одно приглашение, отмена сохраняется, выбор теста не подменяет текст автора', () => {
  const text = 'Как я справляюсь со стрессом?';
  const first = beginMessage(resume('', text), 321);
  assert.deepEqual(testContext(first), { allow_offer: true, hint_test_id: 5 });
  assert.equal(testContext({ ...first, style: 'listen' }).allow_offer, false);
  const offer = { id: 5, kind: 'offer' };
  const chat = answered(first, 'chat', { turn: { id: 17, words: text, mode: 'chat', reply: 'Я рядом.' }, test: offer });
  const declined = resume(JSON.stringify(dismissTest(chat, offer)), '');
  assert.equal(declined.turns[0].test.dismissed, true);
  assert.equal(testContext(beginMessage(edit(declined, 'А если ещё раз?', false), 421)).allow_offer, false);
  const pending = discussTest(edit(chat, 'В процессе', false), 5);
  const restored = resume(JSON.stringify(pending), asEntry(pending));
  assert.deepEqual(testContext(restored), { allow_offer: false, discuss_test_id: 5 });
  assert.deepEqual(requestFor(restored, '2026-12-31').entry_turn_ids, [17]);
  const next = answered(restored, 'chat', { turn: { id: 18, words: pending.outgoing.words, mode: 'chat', reply: 'Вот результат' } });
  assert.deepEqual(next.turns.at(-1).test, { kind: 'source', id: 5 });
  assert.equal(next.words, 'В процессе');
  assert.deepEqual(storySource(next), { words: [text], draft: '' });
});
