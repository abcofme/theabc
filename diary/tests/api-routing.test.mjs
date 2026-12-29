import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { format } from 'date-fns';

const source = readFileSync(new URL('../src/utils/api.js', import.meta.url), 'utf8')
  .replace(/^import .* from '\.\/platform';\n/m, '')
  .replace(/^import .* from 'date-fns';\n/m, '')
  .replaceAll('import.meta.env.VITE_DIRECT_API_URL', '"https://direct.abcofme.ru"')
  .replace(/^export /gm, '');

function fixture({ origin = 'https://abcofme.ru', base = '/', telegram = true, session = null, fetcher = () => new Response('{"ok":true}') } = {}) {
  const calls = [];
  const context = vm.createContext({
    window: { location: { origin } }, isTelegram: telegram,
    Blob, AbortController, setTimeout, clearTimeout, format, isTestSite: base === '/test/',
    apiHeaders: () => ({ Authorization: 'test-session' }),
    getSession: () => session, clearSession() {}, onSessionChange() {},
    fetch: async (path, init) => {
      calls.push({ url: new URL(path, origin).href, init });
      return fetcher(path, init);
    },
  });
  vm.runInContext(`${source.replaceAll('import.meta.env.BASE_URL', JSON.stringify(base))}\nglobalThis.client = { api, apiStream, apiBlob };`, context);
  return { client: context.client, calls };
}

test('Браузер и Telegram не пробуют другой сервер при загрузке приложения', async () => {
  for (const telegram of [false, true]) {
    const { calls } = fixture({ telegram });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 0);
  }
});

test('API, потоковые ответы и аватарки сохраняют домен страницы на обоих путях', async () => {
  for (const origin of ['https://abcofme.ru', 'https://direct.abcofme.ru', 'https://app.abcofme.ru']) {
    for (const telegram of [false, true]) {
      const { client, calls } = fixture({ origin, telegram });
      await client.api('/api/profile');
      await client.apiStream('/api/reports/generate', { type: 'energy' });
      await client.apiBlob('/api/avatar/1');
      assert.deepEqual(calls.map(call => call.url), [
        `${origin}/api/profile`, `${origin}/api/reports/generate`, `${origin}/api/avatar/1`,
      ]);
      assert.ok(calls.every(call => call.init.headers.Authorization === 'test-session'));
    }
  }
});

test('Тестовый стенд отправляет все типы запросов только в собственный API', async () => {
  const { client, calls } = fixture({ base: '/test/', telegram: false });
  await client.api('/api/auth/session');
  await client.api('/api/auth/guest', { method: 'POST' });
  await client.api('/api/diary', { method: 'POST', body: { text: 'Пример' } });
  await client.apiStream('/api/reports/generate', {});
  await client.apiBlob('/api/avatar/1');
  assert.deepEqual(calls.map(call => call.url), [
    'https://abcofme.ru/test/api/auth/session', 'https://abcofme.ru/test/api/auth/guest',
    'https://abcofme.ru/test/api/diary',
    'https://abcofme.ru/test/api/reports/generate', 'https://abcofme.ru/test/api/avatar/1',
  ]);
  assert.equal(calls[1].init.headers['X-ABC-Ember-Day'], format(new Date(), 'yyyy-MM-dd'));
});

test('Дата Огонька передаётся при загрузке профиля и правках на обеих площадках, включая Telegram', async () => {
  for (const [base, session, telegram] of [['/', {}, false], ['/', null, true], ['/test/', {}, false]]) {
    const { client, calls } = fixture({ base, session, telegram });
    await client.api(base === '/' ? '/api/profile' : '/api/test-profile');
    await client.api('/api/diary', { method: 'POST' });
    await client.api('/api/diary/1', { method: 'PATCH' });
    await client.api('/api/tests/1/submit', { method: 'POST' });
    await client.api('/api/tests/1/progress', { method: 'DELETE' });
    await client.api('/api/diary/overview');
    await client.api('/api/auth/logout', { method: 'POST' });
    const day = format(new Date(), 'yyyy-MM-dd');
    assert.deepEqual(calls.map(c => c.init.headers['X-ABC-Ember-Day']), [day, day, day, day, day, undefined, undefined]);
  }
});

test('Сетевая ошибка не отправляет запрос на другой маршрут и не повторяет POST', async () => {
  const failure = new TypeError('Network error');
  const { client, calls } = fixture({ fetcher: () => { throw failure; } });
  await assert.rejects(client.api('/api/profile'), error => error === failure);
  await assert.rejects(client.api('/api/diary', { method: 'POST', body: { event: 'text' } }), error => error === failure);
  assert.deepEqual(calls.map(call => call.url), [
    'https://abcofme.ru/api/profile', 'https://abcofme.ru/api/diary',
  ]);
  assert.equal(calls[1].init.body, '{"event":"text"}');
});

test('Отмена загрузки аватарки не меняет маршрут следующих запросов', async () => {
  const { client, calls } = fixture({ fetcher: (path, init) => {
    init.signal?.throwIfAborted();
    return new Response('{"ok":true}');
  } });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(client.apiBlob('/api/avatar/1', { signal: controller.signal }), { name: 'AbortError' });
  await client.api('/api/profile');
  assert.deepEqual(calls.map(call => call.url), [
    'https://abcofme.ru/api/avatar/1', 'https://abcofme.ru/api/profile',
  ]);
  assert.equal(calls[0].init.signal, controller.signal);
});
