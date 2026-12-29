import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alias, bookGroup, groupId, newLead, noteLimit, readLeads, saveLead, writeLeads,
} from '../src/features/reports/compat/standCrm.js';

function local(t) {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable:true, value:{
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return values;
}

test('Вымышленные заявки, статусы и заметки доступны только своему тестовому профилю', t => {
  local(t);
  const a = -7483920988412345;
  const b = -27;
  const start = readLeads(a).rows;
  const example = newLead(start);
  assert.equal(alias(example.id), 'Пример №1');
  const added = saveLead(start, example);
  assert.equal(newLead(added).id, 2);
  const updated = { ...example, stage:'В работе', todo:'Согласовать время', date:'2027-01-19T13:15', note:'Обсудить пример' };
  const rows = saveLead(added, updated);
  assert.equal(rows.length, start.length + 1);
  assert.equal(writeLeads(a, rows), true);
  assert.deepEqual(readLeads(a).rows[0], updated);
  assert.deepEqual(readLeads(b).rows, start);
  assert.equal(writeLeads(a, rows.filter(item => item.id !== updated.id)), true);
  assert.deepEqual(readLeads(a).rows, start);
  assert.equal(writeLeads(a, []), true);
  assert.deepEqual(readLeads(a).rows, []);
  assert.equal(writeLeads(27, rows), false);
  assert.equal(writeLeads(undefined, rows), false);
});

test('Запись и отмена демогруппы работают с одной заявкой и не затрагивают другие', t => {
  local(t);
  const before = readLeads(-55).rows;
  const booked = bookGroup(before, true);
  assert.equal(booked[0].id, groupId);
  assert.equal(booked.length, before.length + 1);
  const edited = saveLead(booked, { ...booked[0], stage:'Завершена', note:'Пример встречи' });
  assert.equal(writeLeads(-55, edited), true);
  assert.deepEqual(bookGroup(readLeads(-55).rows, true), edited);
  assert.deepEqual(bookGroup(edited, false), before);
});

test('Повреждённые записи не блокируют редактор, сохранение проверяет поля', t => {
  const storage = local(t);
  const row = newLead([]);
  for (const fields of [{ stage:'?' }, { date:'не дата' }, { note:'а'.repeat(noteLimit + 1) }]) {
    assert.equal(writeLeads(-12, [{ ...row, ...fields }]), false);
  }
  writeLeads(-12, [row]);
  storage.set([...storage.keys()][0], '{');
  assert.equal(readLeads(-12).stored, false);
  assert.ok(readLeads(-12).rows.length > 0);
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, get() { throw new Error('недоступно'); } });
  assert.equal(readLeads(-12).stored, false);
  assert.equal(writeLeads(-12, [row]), false);
});
