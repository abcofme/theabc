import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryHeading, initialWords, includesQuestion, insertQuestion, withoutQuestion } from '../src/features/diary/questions.js';

const question = 'Как мне вступить в разговор?';
const thought = 'На встрече мне трудно заговорить.';

test('обычная запись всегда начинается с одной нейтральной подсказки вне текста', () => {
  for (const draft of ['', thought, question]) {
    const words = initialWords(draft);
    assert.equal(entryHeading(words), 'О чём хочешь написать?');
    assert.equal(words, draft);
  }
});

test('вопрос из воронки виден один раз и не заменяет начатый ответ', () => {
  assert.equal(entryHeading(initialWords('', question), question), null);
  assert.equal(entryHeading(initialWords(thought, question), question), question);
});

test('выбранный вопрос попадает в пустое поле, исправленный черновик остаётся как есть', () => {
  assert.equal(initialWords('', question), question);
  assert.equal(initialWords(thought, question), thought);
  assert.equal(initialWords(null, null), '');
});

test('повторная вставка оставляет один вопрос и исходный текст', () => {
  const text = insertQuestion(thought, question);
  assert.equal(text, question + '\n\n' + thought);
  assert.equal(insertQuestion(text, question), text);
  assert.equal(insertQuestion('  ', question), question);
  assert.equal(includesQuestion('  ' + text, question), true);
  assert.equal(includesQuestion(null, question), false);
  assert.equal(includesQuestion(text, ''), false);
});

test('смена вопроса убирает прежнюю подсказку и сохраняет слова автора', () => {
  const extra = '\nОсобенно в начале.';
  const note = insertQuestion(thought, question) + extra;
  assert.equal(withoutQuestion(note, question), thought + extra);
  assert.equal(withoutQuestion(question, question), '');
  const edited = 'С кем мне проще говорить?\n' + thought;
  assert.equal(withoutQuestion(edited, question), edited);
  assert.equal(withoutQuestion(thought + ' ' + question, question), thought + ' ' + question);
});
