import test from 'node:test';
import assert from 'node:assert/strict';
import { beginFirstRun, exitFirstRun, readFirstRun, runKey } from '../src/features/auth/firstRun.js';
import { startsJourney } from '../src/features/auth/standSession.js';
import { readStandLink } from '../src/navigation/routes.js';
import { appearanceKeyFor } from '../src/features/winter/appearance.js';

function tab(t) {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  for (const [name, value] of Object.entries({ sessionStorage: storage, location: { replace: path => data.set('url', path) } })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
    Object.defineProperty(globalThis, name, { value, configurable:true });
  }
  return data;
}

test('Ссылка открывает выбор режима в профиле. Обычный вход начинает знакомство', () => {
  assert.equal(startsJourney('?demo=first'), false);
  assert.equal(readStandLink('?demo=first').tab, 'profile');
  assert.equal(startsJourney(''), true);
});

test('Новый путь даёт отдельный профиль. Перезапуск сбрасывает обучение и оформление только во вкладке', async t => {
  const data = tab(t);
  assert.equal(readFirstRun(), null);
  const ids = ['one','two'];
  const api = async (path, opts) => {
    assert.equal(path, '/api/auth/first-run');
    assert.deepEqual(opts, {method:'POST'});
    return { run_id:ids.shift() };
  };
  data.set('draft', 'Мысль');
  await beginFirstRun(api);
  assert.equal(readFirstRun(), 'one');
  data.set('swipe_tutorial_seen', '1');
  data.set(appearanceKeyFor('/test/'), 'dark');
  await beginFirstRun(api);
  assert.equal(readFirstRun(), 'two');
  assert.equal(data.has('swipe_tutorial_seen'), false);
  assert.equal(data.has(appearanceKeyFor('/test/')), false);
  exitFirstRun();
  assert.equal(readFirstRun(), null);
  assert.equal(data.get('url'), '/test/');
  assert.equal(data.get('draft'), 'Мысль');
});

test('При отказе сервера или неполном ответе старый прогон остаётся доступен', async t => {
  const data = tab(t);
  data.set(runKey, 'original');
  data.set('swipe_tutorial_seen','1');
  await assert.rejects(beginFirstRun(async () => { throw new Error('недоступно'); }));
  await assert.rejects(beginFirstRun(async () => ({})));
  assert.equal(readFirstRun(), 'original');
  assert.equal(data.get('swipe_tutorial_seen'), '1');
});
