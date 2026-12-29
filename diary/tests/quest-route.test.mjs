import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startsJourney, openStand } from '../src/features/auth/standSession.js';
import { compareRows, newRun, noteKey, readNote, resumeRun, writeNote } from '../src/features/quest/route.js';

test('первый вход и рекламная ссылка открывают путь, отдельные сценарии сохраняют свою точку входа', () => {
  for (const search of ['', '?utm_source=social', '?demo=journey']) assert.equal(startsJourney(search), true);
  for (const search of ['?tab=reports', '?demo=story', '?invite=test', '?demo=plan']) assert.equal(startsJourney(search), false);
  assert.equal(startsJourney('', '#invite'), false);
});

test('вход не передаёт серверу сценарий или идентификатор профиля из ссылки', async () => {
  const guest = { user: { id: -7, first_name: null } };
  const api = async (path, params) => {
    assert.equal(path, '/api/auth/guest');
    assert.deepEqual(params, { method: 'POST' });
    return guest;
  };
  assert.equal(await openStand(api, {}), guest);
  assert.equal(await openStand(api, {}), guest);
});

test('прогресс возвращает на незаконченный шаг, новый путь не использует чужие данные', () => {
  const run = { ...newRun(), concern: 1, stage: 'return', entryId: 321 };
  assert.equal(resumeRun(run), run);
  assert.equal(resumeRun({ ...run, concern: 28 }).stage, 'start');
  assert.equal(resumeRun({ ...run, stage: 'old' }).stage, 'start');
  assert.notEqual(newRun().runId, run.runId);
});

test('выбор приоритета больше не останавливает путь после сохранения записи', () => {
  const writing = { ...newRun(), concern: 1, stage: 'record' };
  assert.equal(resumeRun(writing), writing);
  const old = { ...writing, entryId: 321 };
  assert.deepEqual(resumeRun(old), { ...old, stage: 'step' });
  const reply = { ...old, stage: 'answer' };
  assert.equal(resumeRun(reply), reply);
});

test('черновик разделён по гостю и пути, его можно удалить до конца сессии', t => {
  const rows = new Map();
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  t.after(() => old ? Object.defineProperty(globalThis, 'sessionStorage', old) : delete globalThis.sessionStorage);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => rows.get(key), setItem: (key, text) => rows.set(key, text), removeItem: key => rows.delete(key),
  } });
  const key = noteKey(3, 'a');
  assert.ok(writeNote(key, 'О встрече'));
  assert.equal(readNote(noteKey(4, 'a')), '');
  assert.equal(readNote(noteKey(3, 'b')), '');
  assert.equal(readNote(key), 'О встрече');
  assert.ok(writeNote(key, ''));
  assert.equal(rows.size, 0);
});

test('сравнение игнорирует пустые отметки и другие темы, учитывает предыдущий выбор', () => {
  const rows = [
    { id: 8, topic: 'Друзья', value: 'Свобода' },
    { id: 7, topic: 'Друзья', value: '' },
    { id: 6, topic: 'Усталость', value: 'Сон' },
    { id: 5, topic: 'друзья ', value: 'свобода' },
  ];
  const result = compareRows(rows, 8);
  assert.equal(result.count, 3);
  assert.equal(result.pair.id, 5);
  assert.ok(result.same);
  assert.ok(!compareRows(rows, 6).pair);
  assert.ok(!compareRows(rows, 7).own);
});
