// [число отверстий, пуговицы, катушки]. Варианты каждого уровня решаются
// за одно и то же минимальное число ходов, в том числе после поворота и отражения.
const layouts = [
  [
    [6, [4, 5], [1, 2]],
    [6, [2, 4], [5, 1]],
    [6, [1, 2], [4, 5]],
  ],
  [
    [8, [0, 1, 3], [4, 7, 6]],
    [8, [0, 1, 2], [5, 3, 6]],
    [8, [0, 1, 4], [2, 5, 7]],
  ],
  [
    [7, [0, 1, 2], [4, 6, 5]],
    [8, [0, 1, 2], [4, 7, 6]],
    [7, [0, 1, 2], [4, 3, 5]],
  ],
  [
    [10, [0, 1, 2, 6], [7, 5, 8, 3]],
    [10, [0, 1, 2, 3], [7, 5, 8, 6]],
    [10, [0, 1, 2, 4], [6, 5, 9, 7]],
  ],
  [
    [9, [0, 1, 2, 3], [6, 5, 8, 7]],
    [9, [0, 1, 3, 4], [6, 5, 8, 7]],
    [10, [0, 1, 2, 3], [6, 5, 8, 7]],
  ],
  [
    [12, [0, 1, 2, 3, 5], [8, 7, 6, 10, 9]],
    [12, [0, 1, 2, 4, 5], [8, 7, 6, 10, 9]],
    [11, [0, 1, 2, 3, 7], [6, 5, 9, 8, 10]],
  ],
];

export function makeKnot(level, seed = 0) {
  const variants = layouts[level];
  const n = seed >>> 0;
  const [size, buttons, spools] = variants[n % variants.length];
  const shift = Math.floor(n / variants.length) + n % variants.length;
  const place = index => (size + shift + (n % 2 ? -index : index)) % size;
  const slots = Array.from({ length: size }, (_, i) => {
    const angle = 2 * Math.PI * i / size;
    return { x: 180 + 148 * Math.cos(angle), y: 138 + 105 * Math.sin(angle) };
  });
  return { slots, fixed: buttons.map(place), ends: spools.map(place) };
}

export function moveKnot(knot, thread, slot) {
  if (!Number.isInteger(thread) || thread < 0 || thread >= knot.ends.length ||
      !Number.isInteger(slot) || slot < 0 || slot >= knot.slots.length ||
      knot.fixed.includes(slot) || knot.ends.includes(slot)) return knot;
  const ends = knot.ends.slice();
  ends[thread] = slot;
  return { ...knot, ends };
}

// Хорды эллипса пересекаются, если их концы чередуются по контуру.
function intersects(fixed, ends, i, j) {
  const lo = Math.min(fixed[i], ends[i]);
  const hi = Math.max(fixed[i], ends[i]);
  return (lo < fixed[j] && fixed[j] < hi) !== (lo < ends[j] && ends[j] < hi);
}

export function crossings({ fixed, ends }) {
  const pairs = [];
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      if (intersects(fixed, ends, i, j)) pairs.push([i, j]);
    }
  }
  return pairs;
}

// По четыре бита на номер отверстия, максимум пять катушек.
function code(ends) {
  return ends.reduce((value, slot) => (value << 4) | slot, 0);
}

const hints = new WeakMap();

function buildHints({ slots, fixed }) {
  const holes = slots.map((_, i) => i).filter(i => !fixed.includes(i));
  const next = new Map();
  const queue = [];

  // Начинаем поиск сразу из всех положений без пересечений.
  function addGoals(ends) {
    const thread = ends.length;
    if (thread === fixed.length) {
      next.set(code(ends), null);
      queue.push(ends);
      return;
    }
    for (const slot of holes) {
      if (ends.includes(slot)) continue;
      const candidate = [...ends, slot];
      if (!ends.some((_, i) => intersects(fixed, candidate, i, thread))) addGoals(candidate);
    }
  }
  addGoals([]);

  // Любой ход обратим. При обходе в ширину первый путь до каждой из
  // максимум 7 × 6 × 5 × 4 × 3 = 2520 позиций даёт кратчайший путь назад.
  for (let head = 0; head < queue.length; head++) {
    const ends = queue[head];
    for (const slot of holes) {
      if (ends.includes(slot)) continue;
      for (let thread = 0; thread < ends.length; thread++) {
        const previous = ends.slice();
        previous[thread] = slot;
        const key = code(previous);
        if (next.has(key)) continue;
        next.set(key, { thread, slot: ends[thread] });
        queue.push(previous);
      }
    }
  }
  hints.set(fixed, next);
  return next;
}

export function solution(knot) {
  const next = hints.get(knot.fixed) ?? buildHints(knot);
  const moves = [];
  let move = next.get(code(knot.ends));
  while (move) {
    moves.push({ ...move });
    knot = moveKnot(knot, move.thread, move.slot);
    move = next.get(code(knot.ends));
  }
  return moves;
}
