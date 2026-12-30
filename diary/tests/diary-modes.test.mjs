import test from 'node:test';
import assert from 'node:assert/strict';
import { answered, asEntry, beginMessage, edit, firstMode, requestFor, restoreMessage, resume, threadKey, archivedTurns, storySource, preparedStory } from '../src/features/diary/modes/conversation.js';

const day = '2026-12-30';
const question = 'Что запомнилось?';
const chat = answered(resume('', 'Встреча в парке'), 'chat', { reply: question, summary: 'Встретились в парке.' });

test('Обычный текст и ответ из игры переходят в любой режим без потери слов', () => {
  const text = 'Мой день.\n\nПеред сном хочу почитать.';
  const state = resume('', text);
  assert.equal(firstMode('unknown'), 'note');
  assert.equal(firstMode('note'), 'note');
  assert.equal(firstMode('chat'), 'chat');
  assert.equal(firstMode('interview'), 'chat');
  assert.deepEqual(requestFor(state, day, question),
    { mode: 'chat', day, question, words: text, history: [], entry_turn_ids: [], draft: '', remember: true });
  assert.equal(asEntry(state), text);
});

test('Старое интервью открывается в диалоге, выключенная ранее память не мешает учитывать записи', () => {
  const saved = { ...chat, turns: [{ ...chat.turns[0], mode: 'interview' }], remember: false };
  const draft = resume(JSON.stringify(saved), saved.draft + '\n\nЕщё одна мысль');
  const req = requestFor(draft, day);
  assert.equal(req.mode, 'chat');
  assert.equal(req.remember, true);
  assert.equal(req.draft, saved.draft);
  assert.equal(req.words, 'Ещё одна мысль');
  assert.equal(req.history[0].words, chat.turns[0].words);
});

test('Черновик и история сохраняют правку, недописанный ответ и переход между режимами', () => {
  const typed = edit(chat, 'Очень тепло', false);
  assert.equal(asEntry(typed), 'Встретились в парке.\n\nОчень тепло');
  const current = resume(JSON.stringify(chat), asEntry(typed));
  assert.deepEqual(current, typed);
  const request = requestFor(current, day);
  assert.deepEqual(request.history, [{ words: 'Встреча в парке', reply: question }]);
  assert.equal(request.words, 'Очень тепло');
  const edited = edit(current, 'Мне было тепло в парке.', true);
  assert.equal(edited.words, '');
  assert.equal(requestFor(edited, day).draft, 'Мне было тепло в парке.');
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
  const req = requestFor(state, day);
  assert.equal(req.history.length, 8);
  assert.equal(req.history[0].words, 'Мысль 3');
  assert.equal(state.turns.length, 11);
  assert.equal(req.draft, 'Итог 10');
});

test('Следующее сообщение можно писать во время ответа. На сервер уходит только отправленное', () => {
  const sent = beginMessage(edit(chat, 'Увидели белку.', false), 100);
  assert.equal(sent.words, '');
  const typed = edit(sent, 'А ещё…', false);
  const request = requestFor(typed, day);
  assert.equal(request.words, 'Увидели белку.');
  assert.equal(request.draft, chat.draft);
  assert.equal(JSON.stringify(request).includes('А ещё'), false);
  const next = answered(typed, 'chat', { reply: 'Как здорово!', summary: 'В парке увидели белку.' }, 200);
  assert.equal(next.words, 'А ещё…');
  assert.equal(next.outgoing, undefined);
  assert.equal(next.turns.at(-1).sentAt, 100);
  assert.equal(next.turns.at(-1).repliedAt, 200);
  assert.deepEqual(requestFor(next, day).history.at(-1), { words: 'Увидели белку.', reply: 'Как здорово!' });
  assert.deepEqual(resume(JSON.stringify(next), asEntry(next)), next);
});

test('Повтор запроса не дублирует реплику. Правка и перезагрузка возвращают оба текста', () => {
  const sent = beginMessage(edit(chat, 'Первая мысль', false), 100);
  const typed = edit(sent, 'Вторая мысль', false);
  assert.equal(beginMessage(typed, 500), typed);
  assert.equal(requestFor(typed, day).words, 'Первая мысль');
  const restored = restoreMessage(typed);
  assert.equal(restored.words, 'Первая мысль\n\nВторая мысль');
  assert.deepEqual(resume(JSON.stringify(chat), asEntry(typed)), restored);
  assert.equal(asEntry(restored), asEntry(typed));
  assert.deepEqual(restored.turns, chat.turns);
});

test('После сохранения в тот же день старая переписка только в архиве, в диалог идут реплики новой записи', () => {
  const turn = { ...chat.turns[0], id: 21, repliedAt: 170, messageId: 'old' };
  const draft = beginMessage(resume('', 'А завтра на каток'), 200, 'second');
  const req = requestFor(draft, day);
  assert.deepEqual(req.entry_turn_ids, []);
  assert.deepEqual(req.history, []);
  assert.deepEqual(archivedTurns([turn], draft.turns), [turn]);
  assert.equal(req.draft, '');
  assert.equal(req.message_id, 'second');
  const stored = { id: 22, mode: 'chat', messageId: 'second', words: req.words, reply: 'Здорово!', repliedAt: 250 };
  const next = answered(draft, 'chat', { turn: stored, summary: 'Завтра на каток.' });
  assert.equal(asEntry(next), 'Завтра на каток.');
  assert.deepEqual(next.turns, [stored]);
  const followup = requestFor(edit(next, 'Очень жду', false), day);
  assert.deepEqual(followup.entry_turn_ids, [22]);
  assert.deepEqual(followup.history, []);
  assert.ok(!JSON.stringify(followup).includes(turn.words));
  assert.deepEqual(archivedTurns([turn, stored], next.turns), [turn]);
  assert.deepEqual(archivedTurns([turn], next.turns), [turn]);
});

test('Отправка, прерванная закрытием вкладки, сохраняет идентификатор и следующую реплику', () => {
  for (const before of [chat, resume('', '')]) {
    const pending = beginMessage(edit(before, 'Прогулка', false), 501, 'pending');
    const typed = edit(pending, 'Следующая мысль', false);
    const current = resume(JSON.stringify(typed), asEntry(typed));
    assert.deepEqual(typed, current);
    assert.deepEqual(requestFor(current, day), requestFor(pending, day));
    assert.equal(requestFor(current, day).remember, true);
  }
});

test('Ситуация составляется из новых слов автора. Архив, ответы, прежняя выжимка и неотправленное не попадают', () => {
  const turn = beginMessage(edit(chat, 'Я злюсь', false), 501, 'pending');
  assert.equal(requestFor(turn, day).defer_entry, true);
  const updated = answered(edit(turn, 'Ещё не решил', false), 'chat', { reply: 'Может, тебе тревожно?' });
  assert.deepEqual(storySource(updated), { draft: '', words: ['Встреча в парке', 'Я злюсь'] });
  const ready = preparedStory(updated, 'Я злюсь из-за встречи в парке.');
  const manual = edit(ready, 'Я злюсь из-за того, как прошла встреча.', true);
  assert.equal(manual.words, 'Ещё не решил');
  assert.equal(storySource(manual), null);
  const reopened = resume(JSON.stringify(manual), asEntry(manual));
  assert.deepEqual(reopened, manual);
  const more = answered(beginMessage(reopened, 502, 'next'), 'chat', { reply: 'Я рядом.' });
  assert.deepEqual(storySource(more), { draft: manual.draft, words: ['Ещё не решил'] });
  assert.equal(storySource(resume('', 'Обычная запись')), null);
});
