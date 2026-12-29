import test from 'node:test';
import assert from 'node:assert/strict';
import { selectedFriend, EXAMPLE, inviteUrl } from '../src/features/reports/compat/selection.js';

test('Приглашение ведёт в отчёты макета, код ссылки не передаётся серверу при загрузке страницы', () => {
  const url = new URL(inviteUrl('https://abcofme.ru', 'demo_token'));
  assert.equal(url.pathname, '/test/');
  assert.equal(url.search, '?tab=reports');
  assert.equal(url.hash, '#invite=demo_token');
});

test('Пустой слот, явно выбранный пример и возврат после удаления друга', () => {
  assert.equal(selectedFriend([], null), null);
  assert.equal(selectedFriend([], EXAMPLE.id), EXAMPLE);
  assert.equal(selectedFriend([], -8), null);
});

test('Выбор друга важнее готового отчёта, готовый отчёт важнее только портрета', () => {
  const friends = [{ id: -10 }, { id: -11, has_portrait: true }, { id: -12, has_compatibility: true }];
  assert.equal(selectedFriend(friends, -10).id, -10);
  assert.equal(selectedFriend(friends, null).id, -12);
  assert.equal(selectedFriend(friends.slice(0, 2), -12).id, -11);
  assert.equal(selectedFriend(friends, EXAMPLE.id), EXAMPLE);
  assert.equal(selectedFriend(friends, null).id, -12);
});
