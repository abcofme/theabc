import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, saveDraft, clearDraft, entryDraftKey } from '../src/features/diary/drafts.js';
import { clearActiveChats, editorDrafts, separateLegacyDraft, storeActive } from '../src/features/diary/modes/activeDraft.js';
import { asEntry, beginMessage, resume, storySource, threadKey } from '../src/features/diary/modes/conversation.js';
import { transferToDiary } from '../src/features/path/yarn/transfer.js';
import { markNightDraft, nightForEntry } from '../src/features/path/night/link.js';

function storage() {
  const values = {};
  return Object.defineProperties(values, {
    getItem: { value: key => values[key] ?? null },
    setItem: { value: (key, value) => { values[key] = value; } },
    removeItem: { value: key => { delete values[key]; } },
  });
}
beforeEach(() => {
  globalThis.localStorage = storage();
  globalThis.sessionStorage = storage();
});

const owner = -27;
const day = '2026-12-31';
const key = entryDraftKey(day);
const load = () => editorDrafts(owner, key);
const turn = { id: 8, words: 'Видел друга.', reply: 'Как прошла встреча?', mode: 'chat' };
const active = { turns: [turn], words: 'Ещё пишу', draft: '' };
const preview = { ...active, draft: 'Вечером я встретил друга.', prepared: 1 };

function saveChat(target, state, id = owner) {
  assert.ok(saveDraft(id, target, asEntry(state)));
  assert.ok(storeActive(threadKey(id, target), state));
}

test('Диалог не подставляет сообщения в обычную запись и не забирает её текст', () => {
  const { chatKey } = load();
  saveChat(chatKey, active);
  assert.deepEqual(load().note, resume('', ''));
  assert.equal(storySource(load().note), null);
  assert.deepEqual(storySource(load().chat), { draft: '', words: [turn.words] });
  saveDraft(owner, key, 'Моё утро');
  saveChat(chatKey, preview);
  assert.equal(load().note.words, 'Моё утро');
  assert.deepEqual(load().chat, preview);
  clearDraft(owner, key);
  assert.deepEqual(load().chat, preview);
  assert.equal(load().note.words, '');
});

test('Отдельно восстанавливаются неотправленная реплика, обычный текст и незаконченная отправка', () => {
  saveDraft(owner, key, 'Личные планы');
  const { chatKey } = load();
  saveDraft(owner, chatKey, 'Вопрос');
  assert.equal(load().chat.words, 'Вопрос');
  assert.equal(load().note.words, 'Личные планы');
  const pending = beginMessage(active, 100, 'pending');
  saveChat(chatKey, pending);
  assert.deepEqual(load().chat, pending);
  assert.equal(load().note.words, 'Личные планы');
});

test('При обновлении старый разговор с черновиком переносится один раз, даже после правок', () => {
  saveChat(key, preview);
  assert.equal(load().note.words, '');
  assert.deepEqual(load().chat, preview);
  separateLegacyDraft(owner, key);
  assert.equal(readDraft(owner, key), '');
  saveDraft(owner, key, 'Новая запись');
  separateLegacyDraft(owner, key);
  assert.equal(load().note.words, 'Новая запись');
  assert.deepEqual(load().chat, preview);
  assert.equal(localStorage.getItem(threadKey(owner, key)), null);
});

test('При обновлении игра остаётся в обычной записи, авторская правка и переписка в чате', () => {
  const game = 'До утра отложу решение.';
  saveChat(key, preview);
  assert.equal(transferToDiary(owner, day, game), 'ready');
  assert.ok(markNightDraft(owner, day, game));
  separateLegacyDraft(owner, key);
  assert.equal(load().note.words, game);
  assert.ok(nightForEntry(owner, day, key, game));
  assert.deepEqual(load().chat, preview);
});

test('Отдельный разговор о тесте, чужие черновики и очистка истории не затрагивают ручную запись', () => {
  const discussion = 'discussion:' + day + ':7:5:1';
  const { chatKey } = load();
  saveDraft(owner, key, 'Самостоятельная запись');
  saveChat(chatKey, active);
  saveChat(chatKey, preview, owner - 1);
  saveChat(discussion, preview);
  assert.deepEqual(editorDrafts(owner, discussion, null, true).chat, preview);
  assert.deepEqual(load().chat, active);
  clearActiveChats(owner);
  assert.equal(load().note.words, 'Самостоятельная запись');
  assert.deepEqual(load().chat, resume('', ''));
  assert.equal(readDraft(owner, discussion), '');
  assert.deepEqual(editorDrafts(owner - 1, key).chat, preview);
});
