import assert from 'node:assert/strict';
import test from 'node:test';
import { openStand, standUrl } from '../src/features/auth/standSession.js';

test('Прямая ссылка открывает действующий профиль и не заменяет тестировщика гостем', async () => {
  for (const auth_provider of ['password', 'guest']) {
    const calls = [];
    const session = { user: { auth_provider } };
    const api = async path => { calls.push(path); return session; };
    assert.equal(await openStand(api, '?demo=yarn', null), session);
    assert.deepEqual(calls, ['/api/auth/session']);
  }
});

test('Вход по паролю открывается явно, даже когда в браузере уже есть гостевая cookie', async () => {
  const search = '?tab=reports&login=1&demo=yarn';
  assert.equal(await openStand(assert.fail, search), null);
  assert.equal(standUrl('https://abcofme.ru/test/' + search + '#invite=test'),
    'https://abcofme.ru/test/?tab=reports&demo=yarn#invite=test');
});

test('Ошибка проверки не создаёт новый аккаунт', async () => {
  for (const status of [undefined, 403, 429, 500]) {
    const calls = [];
    const failure = Object.assign(new Error(), { status });
    const api = async path => { calls.push(path); throw failure; };
    await assert.rejects(openStand(api, '', null), e => e === failure);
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
    if (path === '/api/auth/guest') return session = { user: { auth_provider: 'guest' } };
    if (session) return session;
    throw Object.assign(new Error(), { status: 401 });
  };
  const [a, b] = await Promise.all([openStand(api, '', locks), openStand(api, '?demo=yarn', locks)]);
  assert.equal(a, b);
  assert.deepEqual(calls, [
    ['/api/auth/session', undefined], ['/api/auth/guest', 'POST'], ['/api/auth/session', undefined],
  ]);
});
