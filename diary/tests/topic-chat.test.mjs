import test from 'node:test';
import assert from 'node:assert/strict';
import { answered, asEntry, beginMessage, edit, preparedStory, requestFor, restoreMessage, resume, selectStyle,
  storySource, threadKey } from '../src/features/diary/modes/conversation.js';

const day = '2026-12-31';
const topic = { id: 'stress' };
const words = 'Переживаю из-за работы';
const first = answered(beginMessage(resume('', words), 100), 'chat',
  { turn: { id: 27, mode: 'chat', words, reply: 'Что тебя тревожит?' } });

test('Переключение режима не отправляет набранное и не подставляет вопрос от имени человека', () => {
  for (const style of ['listen', 'solve']) {
    const next = selectStyle(edit(first, 'Не отправлено', false), style);
    assert.equal(next.outgoing, undefined);
    assert.equal(next.words, 'Не отправлено');
    const req = requestFor(beginMessage(next, 120), day, null, topic);
    assert.equal(req.style, style);
    assert.equal(req.topic, 'stress');
    assert.equal(req.words, 'Не отправлено');
    assert.deepEqual(req.entry_turn_ids, [27]);
    assert.equal(selectStyle(next, style).style, 'support');
    assert.equal(selectStyle(resume('', ''), style).outgoing, undefined);
  }
  assert.notEqual(threadKey(1, 'topic:' + day + ':stress'), threadKey(1, 'topic:' + day + ':sleep'));
});

test('Запрос решения использует текущую беседу и не попадает в запись даже после обновления', () => {
  const request = selectStyle(selectStyle(first, 'listen'), 'solve');
  assert.equal(request.outgoing.words, 'Найти решение');
  assert.equal(asEntry(request), '');
  const pending = resume(JSON.stringify(request), '');
  assert.deepEqual(requestFor(pending, day, null, topic), requestFor(request, day, null, topic));
  assert.equal(restoreMessage(pending).words, '');
  const result = answered(pending, 'chat', { turn: { id: 28, mode: 'chat', words: 'Найти решение', reply: 'Совет' } });
  assert.deepEqual(storySource(resume(JSON.stringify(result), '')), { words: [words], draft: '' });
  assert.equal(storySource({ ...result, prepared: 1, draft: 'Мои слова.' }), null);
  const review = preparedStory(result, 'Свой текст');
  assert.equal(storySource(review), null);
  assert.equal(asEntry(review), 'Свой текст');
});
