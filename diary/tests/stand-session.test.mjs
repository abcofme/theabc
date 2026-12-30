import assert from 'node:assert/strict';
import test from 'node:test';
import { openStand, startsJourney } from '../src/features/auth/standSession.js';

test('Прямая ссылка открывает профиль одним запросом без экрана входа', async () => {
  const calls = [];
  const session = { user: { auth_provider: 'browser' } };
  const api = async (path, options) => { calls.push([path, options]); return session; };
  assert.equal(await openStand(api, null), session);
  assert.deepEqual(calls, [['/api/auth/guest', {method:'POST'}]]);
});

test('Старая ссылка входа не отправляет на пароль, упражнения остаются доступны', () => {
  assert.equal(startsJourney('?login=1'), true);
  assert.equal(startsJourney('?activity=yarn'), false);
});

test('При ошибке входа запрос не повторяется', async () => {
  for (const status of [undefined, 401, 403, 429, 500]) {
    const calls = [];
    const failure = Object.assign(new Error(), { status });
    const api = async path => { calls.push(path); throw failure; };
    await assert.rejects(openStand(api, null), e => e === failure);
    assert.deepEqual(calls, ['/api/auth/guest']);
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
    if (session) return session;
    await Promise.resolve();
    return session = { user: { auth_provider: 'browser' } };
  };
  const [a, b] = await Promise.all([openStand(api, locks), openStand(api, locks)]);
  assert.equal(a, b);
  assert.deepEqual(calls, [
    ['/api/auth/guest', 'POST'], ['/api/auth/guest', 'POST'],
  ]);
});

test('Обычный запуск в Telegram открывает дневник, адресные переходы бота сохраняются', () => {
  const hash = '#tgWebAppData=example&tgWebAppVersion=8.0';
  assert.equal(startsJourney('', hash), true);
  assert.equal(startsJourney('?tab=tests', hash), false);
  assert.equal(startsJourney('', hash, 'billing'), false);
  assert.equal(startsJourney('', '', 'gift_example'), false);
});
