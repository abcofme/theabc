import test from 'node:test';
import assert from 'node:assert/strict';
import { plans, previewChange, readDemoAccess, readPreview, savings, storePreview, trialDays } from '../src/features/billing/previewPlans.js';

const start = new Date(2026, 11, 29, 12).getTime();
const empty = { cards: [], access: null };

test('Макет сверяет итоговую цену каждого срока с помесячной оплатой', () => {
  assert.deepEqual(plans.map(plan => [plan.months, plan.price, plan.price / plan.months, savings(plan)]), [
    [1, 390, 390, 0], [3, 990, 330, 180], [6, 1740, 290, 600], [12, 2940, 245, 1740],
  ]);
});

test('Проба на 21 день действует один раз и не продлевается автоматически', () => {
  const trial = previewChange(empty, { kind: 'trial' }, start);
  assert.equal(trialDays, 21);
  assert.equal(trial.access.until, new Date(2027, 0, 19, 12).getTime());
  assert.equal(previewChange(trial, { kind: 'trial' }, trial.access.until + 1), trial);
  const extended = previewChange(trial, { kind: 'plan', plan: plans[3] }, start);
  assert.equal(extended.access.until, new Date(2028, 0, 19, 12).getTime());
  assert.deepEqual(previewChange(extended, { kind: 'reset' }), empty);
});

test('Срок подарка начинается при открытии и не добавляется второй раз', () => {
  const compose = { kind: 'compose', plan: plans[0], message: '  С Новым годом!  ' };
  assert.equal(previewChange(empty, { ...compose, message: '   ' }), empty);
  const saved = previewChange(empty, compose, start);
  assert.equal(saved.access, null);
  assert.equal(saved.cards[0].message, 'С Новым годом!');
  const accept = { kind: 'gift', id: saved.cards[0].id };
  const accepted = previewChange(saved, accept, new Date(2027, 0, 31, 12).getTime());
  assert.equal(accepted.access.until, new Date(2027, 1, 28, 12).getTime());
  assert.equal(previewChange(accepted, accept), accepted);
  const removed = previewChange(accepted, { ...accept, kind: 'delete' });
  assert.deepEqual(removed.cards, []);
  assert.equal(removed.access.until, accepted.access.until);
});

test('В макете доступ и открытки привязаны к пользователю, истёкший срок не отображается', t => {
  const memory = new Map();
  const events = [];
  const original = Object.getOwnPropertyDescriptors(globalThis);
  for (const [k, value] of Object.entries({
    localStorage: { getItem: key => memory.get(key), setItem: (key, v) => memory.set(key, v) },
    window: { dispatchEvent: event => events.push(event.type) },
  })) {
    Object.defineProperty(globalThis, k, { value, configurable: true });
    t.after(() => original[k] ? Object.defineProperty(globalThis, k, original[k]) : delete globalThis[k]);
  }
  const created = previewChange(empty, { kind: 'trial' });
  storePreview(1, created);
  assert.deepEqual(readDemoAccess(1), created.access);
  assert.equal(readDemoAccess(2), null);
  assert.deepEqual(events, ['preview-access']);
  storePreview(1, { ...created, access: { ...created.access, until: Date.now() - 10 } });
  assert.equal(readDemoAccess(1), null);
  assert.equal(readPreview(1).tried, true);
});
