import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_STORAGE_KEY, readTheme, saveTheme, syncTelegramTheme } from '../src/utils/theme.js';

test('Тема сохраняется и восстанавливается; неизвестное значение оставляет светлую тему', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readTheme(storage), 'light');
  saveTheme(storage, 'light');
  assert.equal(readTheme(storage), 'light');
  storage.setItem(THEME_STORAGE_KEY, 'unknown');
  assert.equal(readTheme(storage), 'light');
  saveTheme(storage, 'dark');
  assert.equal(readTheme(storage), 'dark');
});

test('Недоступное хранилище не прерывает работу темы', () => {
  const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readTheme(storage), 'light');
  assert.doesNotThrow(() => saveTheme(storage, 'light'));
});

test('Цвета Telegram обновляются и при отсутствии поддержки отдельного метода', () => {
  const calls = [];
  const app = {
    setBackgroundColor: color => calls.push(['background', color]),
    setHeaderColor() { throw new Error('unsupported'); },
    setBottomBarColor: color => calls.push(['bottom', color]),
  };
  syncTelegramTheme(app, 'light');
  syncTelegramTheme(app, 'dark');
  assert.deepEqual(calls, [['background', '#E6D0AD'], ['bottom', '#F0DEC0'], ['background', '#3B1819'], ['bottom', '#582626']]);
  assert.doesNotThrow(() => syncTelegramTheme(undefined, 'light'));
});

test('После праздничной палитры Telegram возвращает цвета выбранной темы', () => {
  const colors = {};
  const app = {
    setBackgroundColor: color => { colors.background = color; },
    setHeaderColor: color => { colors.header = color; },
    setBottomBarColor: color => { colors.bar = color; },
  };
  syncTelegramTheme(app, 'dark', { background: '#142640', bar: '#183353' });
  assert.deepEqual(colors, { background: '#142640', header: '#142640', bar: '#183353' });
  syncTelegramTheme(app, 'dark');
  assert.deepEqual(colors, { background: '#3B1819', header: '#3B1819', bar: '#582626' });
});
