import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { diaryTopic } from '../src/features/tests/diaryTopics.js';

const catalog = JSON.parse(readFileSync(new URL('../src/features/tests/questionIllustrations.json', import.meta.url)));
// У опросника Русалова (27) отдельный каталог иллюстраций.
const ids = [...catalog.map(test => test.testId), 27];

test('Each test has its own diary topic, prompt and illustration', () => {
  const topics = ids.map(diaryTopic);
  for (const { topic, question, sheet, position } of topics) {
    assert.match(topic, /^об? \S/);
    assert.match(question, /\?$/);
    assert.match(position, /^(left|right) (top|bottom)$/);
    assert.ok(existsSync(new URL(`../src/assets/tests/diary-topics/${sheet}.webp`, import.meta.url)));
  }
  assert.equal(new Set(topics.map(t => t.topic)).size, ids.length);
  assert.equal(new Set(topics.map(t => t.question)).size, ids.length);
  assert.equal(new Set(topics.map(t => t.sheet + t.position)).size, ids.length);
});

test('Tests without a custom topic still offer a question about the result', () => {
  const fallback = diaryTopic(-1);
  assert.match(fallback.topic, /результат/);
  assert.match(fallback.question, /\?$/);
});
