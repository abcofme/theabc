import test from 'node:test';
import assert from 'node:assert/strict';
import { COLS, ROWS, collect, hint, makeTiles } from '../src/features/path/night/tiles.js';

const size = COLS * ROWS;
function board(...marked) {
  return Array.from({ length: size }, (_, id) => ({
    id, kind: marked.includes(id) ? 3 : (id % COLS + Math.floor(id / COLS)) % 3,
  }));
}

function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

test('На старте есть все четыре фигуры и несколько групп даже при постоянном генераторе', () => {
  const layouts = new Set();
  for (let i = 0; i < 50; i++) {
    const tiles = makeTiles(i < 4 ? () => i / 4 : generator(i));
    assert.equal(tiles.length, 30);
    assert.equal(new Set(tiles.map(t => t.id)).size, 30);
    assert.deepEqual(new Set(tiles.map(t => t.kind)), new Set([0, 1, 2, 3]));
    const groups = new Set();
    for (const index of tiles.keys()) {
      const move = collect(tiles, index, () => 0);
      if (move) groups.add(move.removed.join());
    }
    assert.ok(groups.size >= 3);
    assert.ok(hint(tiles).length >= 3);
    layouts.add(tiles.map(t => t.kind).join());
  }
  assert.ok(layouts.size > 40);
});

test('Отдельные фигуры, диагонали и перенос строки не образуют группу', () => {
  const tiles = board(0, 5, 7, 12, 19, 24);
  assert.deepEqual(hint(tiles), []);
  for (const i of [...tiles.keys(), -1, size, 1.5, '2', null, NaN]) {
    assert.equal(collect(tiles, i), null);
  }
  assert.equal(collect(board(5, 6), 5), null);
});

test('Подсказка находит самую большую группу, удаление захватывает все ветви ровно один раз', () => {
  const large = [7, 8, 13, 14, 15, 20];
  const tiles = board(...large, 4, 5, 28);
  assert.deepEqual(hint(tiles).sort((a, b) => a - b), large);
  for (const i of large) assert.deepEqual(collect(tiles, i, () => 0).removed, large);
  assert.deepEqual(collect(tiles, 5).removed, [4, 5]);
  assert.equal(collect(tiles, 28), null);
});

test('Тупик устраняется новыми фигурами без перекраски старых', () => {
  const tiles = board(0, 6);
  const next = collect(tiles, 0, () => 0).tiles;
  assert.ok(hint(next).length >= 3);
  for (let i = 0; i < size; i++) {
    if (i !== 0 && i !== 6) assert.deepEqual(next[i], tiles[i]);
  }
});

test('После полного сбора и длинной серии ходов сохраняются порядок падения и уникальные id', () => {
  for (const random of [() => 0, () => .999, generator(32)]) {
    let tiles = board(...Array.from({ length: size }, (_, i) => i));
    for (let step = 0; step < 120; step++) {
      const original = tiles.map(t => ({ ...t }));
      const best = hint(tiles);
      assert.ok(best.length >= 3);
      const { tiles: next, removed } = collect(tiles, best[step % best.length], random);
      assert.deepEqual(tiles, original);
      assert.equal(next.length, size);
      assert.equal(new Set(next.map(t => t.id)).size, size);
      assert.ok(next.every(t => Number.isInteger(t.kind) && t.kind >= 0 && t.kind < 4));
      const max = Math.max(...tiles.map(t => t.id));
      for (let col = 0; col < COLS; col++) {
        const kept = tiles.filter((_, i) => i % COLS === col && !removed.includes(i));
        const after = next.filter((_, i) => i % COLS === col);
        assert.deepEqual(after.slice(ROWS - kept.length), kept);
        assert.ok(after.slice(0, ROWS - kept.length).every(t => t.id > max));
      }
      tiles = next;
    }
  }
});
