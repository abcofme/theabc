import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listLeads, mergeLead, newLead, removeLead, saveLead,
} from '../src/features/psychologist/standCrm.js';

test('Кабинет загружает только ответ сервера. Новая форма не подставляет имя, тему, дату или заметку', async () => {
  const rows = await listLeads(async path => {
    assert.equal(path, '/api/cabinet');
    return [];
  });
  assert.deepEqual(rows, []);
  assert.deepEqual(newLead(), { name: '', topic: '', stage: 'Новая', date: '', todo: '', note: '' });
});

test('Запросы на запись передают только поля формы. При изменении и удалении сверяется версия', async () => {
  const calls = [];
  const api = async (path, params) => { calls.push([path, params]); };
  const draft = { ...newLead(), name: 'Псевдоним', topic: 'Тема', date: '2027-01-19T13:15' };
  await saveLead(api, { ...draft, name: '  Псевдоним ', owner_id: 7, revision: 100 });
  const changed = { ...draft, stage: 'В работе', todo: 'Согласовать время', note: 'Следующая встреча' };
  const item = { ...changed, id: 'key', revision: 3, owner_id: 7 };
  await saveLead(api, item);
  await removeLead(api, item);
  assert.deepEqual(calls, [
    ['/api/cabinet', { method: 'POST', body: draft }],
    ['/api/cabinet/key', { method: 'PUT', body: { ...changed, revision: 3 } }],
    ['/api/cabinet/key?revision=3', { method: 'DELETE' }],
  ]);
});

test('Изменения одной заявки сохраняют остальные и не откатываются запоздавшим ответом', () => {
  const a = { ...newLead(), id: 'a', name: 'А', revision: 1 };
  const b = { ...newLead(), id: 'b', name: 'Б', revision: 1 };
  const start = mergeLead([a], b);
  const updated = { ...a, revision: 2, stage: 'Завершена' };
  const rows = mergeLead(start, updated);
  assert.deepEqual(start, [b, a]);
  assert.deepEqual(rows, [b, updated]);
  assert.equal(mergeLead(rows, a), rows);
});

test('Ошибка сервера не приводит к локальному сохранению или фиктивному успешному ответу', async () => {
  const unavailable = async () => { throw new Error('Нет связи'); };
  const stale = { ...newLead(), id: 'a', revision: 48 };
  await assert.rejects(() => listLeads(unavailable), /Нет связи/);
  await assert.rejects(() => saveLead(unavailable, stale), /Нет связи/);
  await assert.rejects(() => removeLead(unavailable, stale), /Нет связи/);
});
