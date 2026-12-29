import assert from 'node:assert/strict';
import test from 'node:test';
import { openStand, startsJourney } from '../src/features/auth/standSession.js';

test('Прямая ссылка открывает действующий профиль без нового входа', async () => {
  for (const auth_provider of ['browser']) {
    const calls = [];
    const session = { user: { auth_provider } };
    const api = async path => { calls.push(path); return session; };
    assert.equal(await openStand(api, null), session);
    assert.deepEqual(calls, ['/api/auth/session']);
  }
});

test('Старая ссылка входа не отправляет на пароль, упражнения остаются доступны', () => {
  assert.equal(startsJourney('?login=1'), true);
  assert.equal(startsJourney('?activity=yarn'), false);
});

test('Ошибка проверки не создаёт новый аккаунт', async () => {
  for (const status of [undefined, 403, 429, 500]) {
    const calls = [];
    const failure = Object.assign(new Error(), { status });
    const api = async path => { calls.push(path); throw failure; };
    await assert.rejects(openStand(api, null), e => e === failure);
    assert.deepEqual(calls, ['/api/auth/session']);
  }
});

test('Одновременный запуск стенда в двух вкладках создаёт одного гостя', async () => {
  const calls = [];
  let queue = Promise.resolve();
  const locks = {
    request(name, action) {
      assert.equal(name, 'azbuka-test-session');
      return queue = queue.then(action);
    },
  };
  let session;
  const api = async (path, options) => {
    calls.push([path, options?.method]);
    if (path === '/api/auth/guest') return session = { user: { auth_provider: 'browser' } };
    if (session) return session;
    throw Object.assign(new Error(), { status: 401 });
  };
  const [a, b] = await Promise.all([openStand(api, locks), openStand(api, locks)]);
  assert.equal(a, b);
  assert.deepEqual(calls, [
    ['/api/auth/session', undefined], ['/api/auth/guest', 'POST'], ['/api/auth/session', undefined],
  ]);
});
