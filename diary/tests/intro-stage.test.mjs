import assert from 'node:assert/strict';
import test from 'node:test';
import { introStage } from '../src/features/profile/introStage.js';
import { readDeepLink } from '../src/navigation/routes.js';

const today = '2026-12-29';
const fresh = { intro: {}, passed_tests: 0 };
const answered = { intro: { first_answer_at: '2026-12-29T23:55:00' }, passed_tests: 1 };

test('У нового пользователя есть выбор темы, сохранённая запись не считается ответом', () => {
  assert.equal(introStage(fresh, today), 'new');
  const saved = { ...fresh, intro: { has_entry: true } };
  assert.equal(introStage(saved, today), 'saved');
  assert.equal(introStage(saved, today, false, true), 'resume');
  assert.equal(introStage({ ...saved, passed_tests: 1 }, today), 'tested');
});

test('Обычный профиль открывается со следующего местного дня после теста и ответа', () => {
  assert.equal(introStage(answered, today), 'answered');
  assert.equal(introStage(answered, '2026-12-30'), 'active');
  assert.equal(introStage({ ...answered, passed_tests: 0 }, '2026-12-30'), 'new');
});

test('Знакомство можно пропустить до завершения теста и вернуть', () => {
  assert.equal(introStage(fresh, today, true, true), 'skipped');
  assert.equal(introStage(fresh, today, false, true), 'resume');
});

test('Я открывается по умолчанию только на стенде. Ссылки на вкладки сохраняют приоритет', () => {
  assert.equal(readDeepLink('').tab, 'tests');
  assert.equal(readDeepLink('', undefined, 'profile').tab, 'profile');
  for (const tab of ['diary', 'tests', 'profile']) {
    assert.equal(readDeepLink('?tab=' + tab, undefined, 'profile').tab, tab);
  }
});
