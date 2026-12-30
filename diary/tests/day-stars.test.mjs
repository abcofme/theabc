import test from 'node:test';
import assert from 'node:assert/strict';
import { readFavorite, saveFavorite } from '../src/features/diary/dayStars.js';

const guest = -8895000000000000;
const day = '2026-12-30';
const key = `azbuka:day-stars:v1:${guest}:${day}`;
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
test.beforeEach(() => storage.clear());

test('отметки полигона не попадают в основной дневник', () => {
  const other = key.replace('azbuka:', 'azbuka-test:');
  storage.set(other, JSON.stringify({ favorite: 5 }));
  assert.equal(readFavorite(guest, day, [5, 12]), null);
  assert.ok(saveFavorite(guest, day, 12));
  assert.equal(JSON.parse(storage.get(other)).favorite, 5);
  assert.equal(readFavorite(guest, day, [5, 12]), 12);
});

test('для дня можно выбрать, заменить и снять главный момент', () => {
  assert.equal(readFavorite(guest, day, [5, 12]), null);
  assert.ok(saveFavorite(guest, day, 5));
  assert.equal(readFavorite(guest, day, [5, 12]), 5);
  assert.ok(saveFavorite(guest, day, 12));
  assert.equal(readFavorite(guest, day, [5, 12]), 12);
  assert.deepEqual([...storage.values()].map(item => JSON.parse(item)), [{ favorite: 12 }]);
  assert.ok(saveFavorite(guest, day, null));
  assert.equal(storage.size, 0);
  assert.equal(readFavorite(guest, day, [5, 12]), null);
});

test('прежний выбор восстанавливается без записи до явного изменения', t => {
  const old = JSON.stringify({ seen: [5, 12], favorite: 12 });
  storage.set(key, old);
  const write = t.mock.method(localStorage, 'setItem');
  const remove = t.mock.method(localStorage, 'removeItem');
  assert.equal(readFavorite(guest, day, []), null);
  assert.equal(readFavorite(guest, day, [5]), null);
  assert.equal(readFavorite(guest, day, [12]), 12);
  assert.equal(write.mock.callCount(), 0);
  assert.equal(remove.mock.callCount(), 0);
  assert.equal(storage.get(key), old);
  assert.ok(saveFavorite(guest, day, 5));
  assert.deepEqual(JSON.parse(storage.get(key)), { favorite: 5 });
  assert.equal(readFavorite(guest, day, [5, 12]), 5);
  storage.set(key, old);
  assert.ok(saveFavorite(guest, day, null));
  assert.equal(readFavorite(guest, day, [5, 12]), null);
});

test('выбор виден только владельцу и только среди записей выбранного дня', () => {
  const tomorrow = '2026-12-31';
  assert.ok(saveFavorite(guest, day, 5));
  assert.equal(readFavorite(guest, day, [12]), null);
  assert.equal(readFavorite(guest, tomorrow, [5]), null);
  assert.equal(readFavorite(81, day, [5]), null);
  assert.ok(saveFavorite(81, day, 12));
  assert.ok(saveFavorite(guest, tomorrow, 15));
  assert.ok(saveFavorite(guest, day, null));
  assert.equal(readFavorite(81, day, [12]), 12);
  assert.equal(readFavorite(guest, tomorrow, [15]), 15);
});

test('некорректный номер записи не сбрасывает предыдущий выбор', () => {
  assert.ok(saveFavorite(guest, day, 5));
  const invalid = ['5', 0, undefined, NaN, -5, 1.5, { id: 5, event: 'Личные слова' }, true, 2 ** 53];
  for (const id of invalid) assert.equal(saveFavorite(guest, day, id), false);
  assert.equal(readFavorite(guest, day, [5]), 5);
  for (const favorite of invalid) {
    storage.set(key, JSON.stringify({ favorite }));
    assert.equal(readFavorite(guest, day, invalid), null);
  }
  for (const seen of ['5', null, [12]]) {
    storage.set(key, JSON.stringify({ seen, favorite: 5 }));
    assert.equal(readFavorite(guest, day, [5, 12]), null);
  }
});

test('без действующего профиля или даты хранилище не открывается', t => {
  const read = t.mock.method(localStorage, 'getItem');
  const write = t.mock.method(localStorage, 'setItem');
  const remove = t.mock.method(localStorage, 'removeItem');
  const invalid = [[undefined, day], [0, day], [String(guest), day], [guest, null], [guest, '2026-02-29']];
  for (const [owner, date] of invalid) {
    assert.equal(readFavorite(owner, date, [5]), null);
    assert.equal(saveFavorite(owner, date, 5), false);
    assert.equal(saveFavorite(owner, date, null), false);
  }
  assert.equal(read.mock.callCount(), 0);
  assert.equal(write.mock.callCount(), 0);
  assert.equal(remove.mock.callCount(), 0);
});

test('при ошибках чтения, изменения и снятия прежняя отметка остаётся в хранилище', t => {
  storage.set(key, '{');
  assert.equal(readFavorite(guest, day, [5]), null);
  const old = JSON.stringify({ seen: [5], favorite: 5 });
  storage.set(key, old);
  t.mock.method(localStorage, 'getItem', () => { throw new Error('blocked'); });
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota'); });
  t.mock.method(localStorage, 'removeItem', () => { throw new Error('blocked'); });
  assert.equal(readFavorite(guest, day, [5]), null);
  assert.equal(saveFavorite(guest, day, 12), false);
  assert.equal(saveFavorite(guest, day, null), false);
  assert.equal(storage.get(key), old);
});
