import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { addDays, format } from 'date-fns';
import { week, winterForDay } from '../src/features/winter/winter.js';
import { appearanceKey, appearanceKeyFor, appearanceNames, previewWinter, readAppearance, saveAppearance } from '../src/features/winter/appearance.js';
import startup from '../src/features/winter/startup.js';

test('Оформление действует с 14 декабря по 14 января включительно только в этом сезоне', () => {
  for (const date of ['2025-12-31', '2026-12-13', '2027-01-15', '2027-12-14']) {
    assert.equal(winterForDay(date), null);
  }
  assert.equal(winterForDay('2026-12-31').id, 'clock');
  assert.equal(winterForDay('2027-01-01').id, 'pine');
});

test('Семь тем повторяются по кругу, вопрос за весь сезон не повторяется', () => {
  const days = Array.from({ length: 32 }, (_, i) => format(addDays(new Date(2026, 11, 14), i), 'yyyy-MM-dd'));
  const season = days.map(winterForDay);
  assert.equal(new Set(season.map(day => day.id)).size, 7);
  assert.equal(new Set(season.map(day => day.question)).size, days.length);
  season.forEach((day, i) => {
    assert.deepEqual(day, winterForDay(days[i]));
    assert.equal(day.id, season[i % 7].id);
    assert.match(day.question, /\?$/);
  });
});

test('На полигоне доступны обе базовые темы и все семь сцен независимо от сезона', () => {
  const day = '2026-12-30';
  const outside = '2027-02-01';
  assert.equal(previewWinter(day, 'auto').id, 'rink');
  assert.equal(previewWinter(outside, 'auto'), null);
  assert.deepEqual(previewWinter(day, 'unknown'), winterForDay(day));
  for (const base of ['light', 'dark']) assert.equal(previewWinter(day, base), null);
  for (const scene of week) {
    assert.ok(appearanceNames[scene.id]);
    assert.deepEqual(previewWinter(day, scene.id), { ...scene, question: winterForDay(day).question });
    assert.equal(previewWinter(outside, scene.id).id, scene.id);
    assert.match(previewWinter(outside, scene.id).question, /\?$/);
  }
});

test('Полигон хранит выбор отдельно и безопасно возвращается к календарю', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const data = new Map([['azbuka-theme', 'dark'], [appearanceKey, 'constructor']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key), setItem: (key, value) => data.set(key, value),
  } });
  assert.equal(readAppearance(), 'auto');
  for (const choice of Object.keys(appearanceNames)) {
    assert.equal(saveAppearance(choice), true);
    assert.equal(readAppearance(), choice);
  }
  assert.equal(saveAppearance('unknown'), false);
  assert.equal(data.get('azbuka-theme'), 'dark');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('закрыто'); } });
  assert.equal(readAppearance(), 'auto');
  assert.equal(saveAppearance('post'), false);
});

test('Первая отрисовка совпадает с выбором в приложении, обычная сборка игнорирует выбор полигона', () => {
  function beforeReact(base, choice, source = '/test/') {
    startup.configResolved({ base });
    const [{ children }] = startup.transformIndexHtml();
    const dataset = { theme: 'light' };
    runInNewContext(children, {
      Date: class extends Date { constructor() { super(2026, 11, 31); } },
      document: { documentElement: { dataset }, querySelector: () => ({}) },
      getComputedStyle: () => ({ getPropertyValue: () => '#fff' }),
      localStorage: { getItem: key => key === appearanceKeyFor(source) ? choice : null },
    });
    return dataset;
  }
  for (const choice of Object.keys(appearanceNames)) {
    const scene = previewWinter('2026-12-31', choice);
    assert.deepEqual(beforeReact('/test/', choice), scene ? { theme: scene.theme, winter: scene.id } : { theme: choice });
  }
  assert.notEqual(appearanceKeyFor('/test/'), appearanceKeyFor('/'));
  assert.equal(appearanceKey, appearanceKeyFor('/'));
  assert.equal(beforeReact('/', 'post', '/').winter, 'post');
  assert.equal(beforeReact('/test/', 'post', '/').winter, 'clock');
  assert.deepEqual(beforeReact('/', 'post'), { theme: 'dark', winter: 'clock' });
});
