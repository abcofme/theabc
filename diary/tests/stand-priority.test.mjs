import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmPair, suggestPair, validPairs } from '../src/features/reports/priorityMatches.js';

const first = { id: 2, version: 'a', event: 'Коллега попросил помочь с отчётом.', topic: 'Работа', value: 'Сроки' };
const second = { id: 3, version: 'b', event: 'Сотрудница просила о помощи.', topic: 'Просьба', value: 'Семья' };
const other = { id: 4, version: 'c', event: 'Работали в офисе до вечера.', topic: 'Работа', value: 'Порядок' };

test('Общего названия недостаточно, несколько общих деталей дают подсказку и с разными названиями', () => {
  assert.equal(suggestPair([other, first]), null);
  assert.deepEqual(suggestPair([other, first, second]), [2, 3]);
  assert.equal(suggestPair([first, { ...second, value: '' }]), null);
});

test('Отправляются только подтверждённые ссылки на актуальные версии двух записей', () => {
  assert.deepEqual(validPairs([], [first, second]), []);
  const pair = confirmPair(first, second);
  assert.deepEqual(pair, { first: { id: 2, version: 'a' }, second: { id: 3, version: 'b' } });
  assert.deepEqual(validPairs([pair], [first, second]), [pair]);
  assert.deepEqual(validPairs([pair], [first, { ...second, version: 'd' }]), []);
  assert.deepEqual(validPairs([pair], [first, other]), []);
});
