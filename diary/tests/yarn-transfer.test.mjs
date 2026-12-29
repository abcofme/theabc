import test from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, saveDraft, entryDraftKey } from '../src/features/diary/drafts.js';
import { transferToDiary } from '../src/features/path/yarn/transfer.js';

const day = '2026-12-30';
const key = entryDraftKey(day);
const values = new Map();
globalThis.localStorage = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
};

test('перенос дописывает сегодняшний черновик, не трогает другие дни, профили и ответы по тесту', () => {
  const other = entryDraftKey('2026-12-29');
  const focus = entryDraftKey(day, { test_id: 3, question: 'Что произошло?' });
  saveDraft(10, key, 'Записано ранее.');
  saveDraft(10, other, 'Вчера.');
  saveDraft(10, focus, 'Ответ по тесту.');
  saveDraft(20, key, 'Мой день.');
  const story = 'Событие.\n\nМой шаг.';
  for (let n = 0; n < 2; n++) assert.equal(transferToDiary(10, day, story, 'Мои слова.'), 'ready');
  assert.equal(readDraft(10, key), 'Записано ранее.\n\nМои слова.\n\n' + story);
  assert.equal(readDraft(10, other), 'Вчера.');
  assert.equal(readDraft(10, focus, null, true), 'Ответ по тесту.');
  assert.equal(readDraft(20, key), 'Мой день.');
});

test('без согласия на перенос слов из знакомства добавляет только рассказ', () => {
  assert.equal(transferToDiary(30, day, 'Мне было обидно.'), 'ready');
  assert.equal(readDraft(30, key), 'Мне было обидно.');
});

test('при переполнении и отказе хранилища исходная запись остаётся на месте', t => {
  const text = 'Большой черновик. '.repeat(1300);
  saveDraft(40, key, text);
  assert.equal(transferToDiary(40, day, 'а'.repeat(1000)), 'long');
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota'); });
  assert.equal(transferToDiary(40, day, 'Дополнение.'), 'error');
  assert.equal(readDraft(40, key), text);
});
