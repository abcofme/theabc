import test from 'node:test';
import assert from 'node:assert/strict';
import { changeStar, cleanStars, readStars, saveStars } from '../src/features/diary/dayStars.js';

const guest = -8895000000000000;
const day = '2026-12-30';
const empty = Object.freeze({ seen: Object.freeze([]), favorite: null });
const storage = new Map();
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};

test('открытие зажигает одну звезду, главный момент можно изменить и снять, сохранив просмотр', () => {
  const first = changeStar(empty, 5, 'see');
  assert.deepEqual(changeStar(first, 5, 'see'), first);
  const main = changeStar(first, 12, 'favorite');
  assert.deepEqual(main, { seen: [5, 12], favorite: 12 });
  assert.deepEqual(changeStar(main, 5, 'see'), main);
  const replaced = changeStar(main, 5, 'favorite');
  assert.deepEqual(replaced, { seen: [5, 12], favorite: 5 });
  assert.deepEqual(changeStar(replaced, 5, 'favorite'), { seen: [5, 12], favorite: null });
  assert.deepEqual(first, { seen: [5], favorite: null });
});

test('профиль, дата и исходные записи ограничивают восстановление звёзд', () => {
  storage.clear();
  const state = { seen: [5, 12], favorite: 12 };
  assert.ok(saveStars(guest, day, { ...state, event: 'Личные слова', priority: 'Забота' }));
  assert.deepEqual(JSON.parse([...storage.values()][0]), state);
  assert.deepEqual(readStars(guest, day, [5, 12, 15]), state);
  assert.deepEqual(readStars(guest, day, [5, 15]), { seen: [5], favorite: null });
  assert.deepEqual(readStars(guest, day, []), empty);
  assert.deepEqual(readStars(guest, '2026-12-31', [5, 12]), empty);
  assert.deepEqual(readStars(81, day, [5, 12]), empty);
  assert.ok(saveStars(guest, day, empty));
  assert.equal(storage.size, 0);
});

test('неизвестные действия и некорректные номера не зажигают звёзды', () => {
  const bad = ['15', 0, null, NaN, -15, 1.5, {}, true, 2 ** 53];
  for (const id of bad) assert.deepEqual(changeStar(empty, id, 'favorite'), empty);
  assert.deepEqual(changeStar(empty, 15, 'delete'), empty);
  assert.deepEqual(cleanStars({ seen: [...bad, 5, 5], favorite: '15' }, [...bad, 5, 15]),
    { seen: [5], favorite: null });
  assert.deepEqual(cleanStars({ seen: '5', favorite: 5 }, [5]), empty);
  assert.deepEqual(cleanStars(null, []), empty);
});

test('без действующего профиля или даты хранилище не открывается', t => {
  const read = t.mock.method(localStorage, 'getItem');
  const write = t.mock.method(localStorage, 'setItem');
  const invalid = [[undefined, day], [0, day], [String(guest), day], [guest, null], [guest, '2026-02-29']];
  for (const [owner, date] of invalid) {
    assert.deepEqual(readStars(owner, date, [5]), empty);
    assert.equal(saveStars(owner, date, changeStar(empty, 5, 'see')), false);
  }
  assert.equal(read.mock.callCount(), 0);
  assert.equal(write.mock.callCount(), 0);
});

test('ошибки чтения и записи не мешают продолжать игру в открытом окне', t => {
  const state = changeStar(empty, 5, 'favorite');
  t.mock.method(localStorage, 'getItem', () => '{');
  assert.deepEqual(readStars(guest, day, [5]), empty);
  localStorage.getItem.mock.mockImplementation(() => { throw new Error('blocked'); });
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota'); });
  assert.deepEqual(readStars(guest, day, [5]), empty);
  assert.equal(saveStars(guest, day, state), false);
  assert.deepEqual(changeStar(state, 12, 'see'), { seen: [5, 12], favorite: 5 });
});
