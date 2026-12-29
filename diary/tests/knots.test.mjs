import test from 'node:test';
import assert from 'node:assert/strict';
import { crossings, makeKnot, moveKnot, solution } from '../src/features/path/yarn/knots.js';

const depths = [1, 2, 3, 3, 4, 5];

test('Каждый вариант стартует с нужной сложностью и свободными местами', () => {
  for (const [level, depth] of depths.entries()) {
    const starts = new Set();
    for (let seed = 0; seed < 12; seed++) {
      const knot = makeKnot(level, seed);
      const { slots, fixed, ends } = knot;
      assert.deepEqual(knot, makeKnot(level, seed));
      starts.add([fixed, ends].join('|'));
      assert.equal(ends.length, [2, 3, 3, 4, 4, 5][level]);
      assert.equal(fixed.length, ends.length);
      assert.equal(new Set([...fixed, ...ends]).size, ends.length * 2);
      assert.ok([...fixed, ...ends].every(i => slots[i]));
      assert.ok([1, 2].includes(slots.length - 2 * ends.length));
      for (const [i, { x, y }] of slots.entries()) {
        const next = slots[(i + 1) % slots.length];
        assert.ok(Math.hypot(next.x - x, next.y - y) >= 51);
        assert.ok(Math.abs(Math.hypot((x - 180) / 148, (y - 138) / 105) - 1) < 1e-10);
      }
      assert.equal(solution(knot).length, depth);
    }
    assert.ok(starts.size >= 6);
  }
});

test('Занятые места и ошибочные ходы игнорируются, ходы и подсказки не портят исходную доску', () => {
  const knot = makeKnot(0);
  const original = structuredClone(knot);
  const free = knot.slots.findIndex((_, i) => !knot.fixed.includes(i) && !knot.ends.includes(i));
  for (const slot of [...knot.fixed, ...knot.ends, -1, knot.slots.length, 0.5, '0', null]) {
    assert.equal(moveKnot(knot, 0, slot), knot);
  }
  for (const thread of [-1, knot.ends.length, 0.5, null, '1']) {
    assert.equal(moveKnot(knot, thread, free), knot);
  }
  const moved = moveKnot(knot, 0, free);
  assert.notEqual(moved, knot);
  assert.deepEqual(moved.ends, [free, knot.ends[1]]);
  solution(knot)[0].slot = -1;
  assert.deepEqual(solution(knot), solution(original));
  assert.deepEqual(knot, original);
});

// Независимая проверка по реальным координатам отрезков на экране.
function geometricCrossings({ slots, fixed, ends }) {
  const side = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const pairs = [];
  for (let i = 0; i < fixed.length; i++) {
    const a = slots[fixed[i]], b = slots[ends[i]];
    for (let j = i + 1; j < fixed.length; j++) {
      const c = slots[fixed[j]], d = slots[ends[j]];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) pairs.push([i, j]);
    }
  }
  return pairs;
}

test('Из любого положения подсказки ведут к победе по кратчайшему пути', () => {
  for (const level of depths.keys()) {
    for (let seed = 0; seed < 3; seed++) {
      const start = makeKnot(level, seed);
      const states = new Map([[start.ends.join(), start]]);
      for (const knot of states.values()) {
        const pairs = geometricCrossings(knot);
        assert.deepEqual(crossings(knot), pairs);
        const moves = solution(knot);
        assert.equal(moves.length === 0, pairs.length === 0);
        let current = knot;
        for (const { thread, slot } of moves) {
          const next = moveKnot(current, thread, slot);
          assert.notEqual(next, current);
          current = next;
        }
        assert.equal(geometricCrossings(current).length, 0);

        // Если ни один сосед не сокращает путь более чем на один ход,
        // любой найденный путь такой длины оптимален.
        for (const slot of knot.slots.keys()) {
          if (knot.fixed.includes(slot) || knot.ends.includes(slot)) continue;
          for (const thread of knot.ends.keys()) {
            const next = moveKnot(knot, thread, slot);
            assert.ok(solution(next).length >= moves.length - 1);
            const key = next.ends.join();
            if (!states.has(key)) states.set(key, next);
          }
        }
      }
      const holes = start.slots.length - start.fixed.length;
      assert.equal(states.size, start.ends.reduce((count, _, i) => count * (holes - i), 1));
    }
  }
});
