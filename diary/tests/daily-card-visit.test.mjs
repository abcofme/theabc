import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyCardDue, markDailyCardShown } from '../src/features/diary/dailyCardVisit.js';

test('Карта учитывает фактический показ, профиль и местную дату даже после перезагрузки', async t => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) };
  t.after(() => { delete globalThis.localStorage; });

  const day = '2026-12-31';
  assert.equal(dailyCardDue(1, day), true);
  assert.equal(storage.size, 0);
  markDailyCardShown(1, day);
  assert.equal(dailyCardDue(1, day), false);
  assert.equal(dailyCardDue(2, day), true);

  const reload = await import('../src/features/diary/dailyCardVisit.js?reload');
  assert.equal(reload.dailyCardDue(1, day), false);
  assert.equal(reload.dailyCardDue(1, '2027-01-01'), true);
  reload.markDailyCardShown(1, '2027-01-01');
  assert.deepEqual([...storage.values()], ['2027-01-01']);
});

test('При недоступном хранилище карта не повторяется в рамках сеанса', t => {
  globalThis.localStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  t.after(() => { delete globalThis.localStorage; });
  assert.equal(dailyCardDue(3, '2027-01-01'), true);
  markDailyCardShown(3, '2027-01-01');
  assert.equal(dailyCardDue(3, '2027-01-01'), false);
  assert.equal(dailyCardDue(3, '2027-01-02'), true);
});
