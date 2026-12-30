import test from 'node:test';
import assert from 'node:assert/strict';
import { answered, asEntry, edit, firstMode, requestFor, resume, threadKey } from '../src/features/diary/modes/conversation.js';

const day = '2026-12-30';
const question = 'Что запомнилось?';
const chat = answered(resume('', 'Встреча в парке'), 'chat', { reply: question, summary: 'Встретились в парке.' });

test('Обычный текст и ответ из игры переходят в любой режим без потери слов', () => {
  const text = 'Мой день.\n\nПеред сном хочу почитать.';
  const state = resume('', text);
  assert.equal(firstMode('unknown'), 'note');
  for (const mode of ['chat', 'interview']) {
    assert.equal(firstMode(mode), mode);
    const req = requestFor(state, mode, day, question);
    assert.deepEqual(req, { mode, day, question, words: text, history: [], draft: '', remember: false });
    assert.equal(asEntry(state), text);
  }
});

test('Черновик и история сохраняют правку, недописанный ответ и переход между режимами', () => {
  const typed = edit(chat, 'Очень тепло', false);
  assert.equal(asEntry(typed), 'Встретились в парке.\n\nОчень тепло');
  const current = resume(JSON.stringify(chat), asEntry(typed));
  assert.deepEqual(current, typed);
  const interview = requestFor(current, 'interview', day);
  assert.deepEqual(interview.history, [{ words: 'Встреча в парке', reply: question }]);
  assert.equal(interview.words, 'Очень тепло');
  const edited = edit(current, 'Мне было тепло в парке.', true);
  assert.equal(edited.words, '');
  assert.equal(requestFor(edited, 'chat', day).draft, 'Мне было тепло в парке.');
  assert.equal(asEntry(edited), edited.draft);
  assert.equal(edited.turns[0].words, 'Встреча в парке');
});

test('После смены профиля или замены черновика прежние реплики не подмешиваются', () => {
  assert.notEqual(threadKey(-17, day), threadKey(-18, day));
  assert.notEqual(threadKey(-17, day), threadKey(-17, '2026-12-29'));
  for (const raw of ['{', JSON.stringify(chat), '{"turns":[{}]}']) {
    const next = resume(raw, 'Другой день');
    assert.equal(next.turns.length, 0);
    assert.equal(asEntry(next), 'Другой день');
  }
});

test('В запрос идут последние восемь пар и итог, исходные сообщения остаются во вкладке', () => {
  let state = chat;
  for (let n = 1; n <= 10; n++) state = answered(edit(state, 'Мысль ' + n, false), 'chat',
    { reply: 'Ответ ' + n, summary: 'Итог ' + n });
  const req = requestFor(state, 'interview', day);
  assert.equal(req.history.length, 8);
  assert.equal(req.history[0].words, 'Мысль 3');
  assert.equal(state.turns.length, 11);
  assert.equal(req.draft, 'Итог 10');
});
