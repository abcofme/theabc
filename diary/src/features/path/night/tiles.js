export const COLS = 6;
export const ROWS = 5;
const size = COLS * ROWS;
const kinds = 4;

const adjacent = Array.from({ length: size }, (_, i) => {
  const cells = [];
  if (i >= COLS) cells.push(i - COLS);
  if (i + COLS < size) cells.push(i + COLS);
  if (i % COLS) cells.push(i - 1);
  if (i % COLS < COLS - 1) cells.push(i + 1);
  return cells;
});

function cluster(tiles, start, seen = new Set()) {
  const cells = [start];
  seen.add(start);
  for (const cell of cells) {
    for (const next of adjacent[cell]) {
      if (seen.has(next) || tiles[next].kind !== tiles[start].kind) continue;
      cells.push(next);
      seen.add(next);
    }
  }
  return cells;
}

function groups(tiles) {
  const seen = new Set();
  const matches = [];
  for (let i = 0; i < size; i++) {
    if (seen.has(i)) continue;
    const cells = cluster(tiles, i, seen);
    if (cells.length >= 2) matches.push(cells);
  }
  return matches.sort((a, b) => b.length - a.length);
}

export function hint(tiles) {
  return groups(tiles)[0] ?? [];
}

const pick = (random, count) => Math.floor(random() * count);
// Сдвиг сохраняет равномерность и не даёт целому полю стать одноцветным,
// если источник случайных чисел повторяет одно значение.
const tile = (id, random) => ({ id, kind: (id + pick(random, kinds)) % kinds });

export function makeTiles(random = Math.random) {
  const tiles = Array.from({ length: size }, (_, id) => tile(id, random));
  const matches = groups(tiles);
  if (matches.length >= 3 && matches[0].length >= 3 && new Set(tiles.map(t => t.kind)).size === kinds) {
    return tiles;
  }
  // Даже с постоянным генератором даём несколько разных ходов без повторных бросков.
  const colors = [0, 1, 2, 3];
  for (const corner of [0, 3, 3 * COLS, 3 * COLS + 3]) {
    const kind = colors.splice(pick(random, colors.length), 1)[0];
    const base = corner + pick(random, 2);
    const cells = [base, base + 1, base + COLS, base + COLS + 1];
    cells.splice(pick(random, cells.length), 1);
    for (const i of cells) tiles[i].kind = kind;
  }
  return tiles;
}

export function collect(tiles, index, random = Math.random) {
  if (!Number.isInteger(index) || index < 0 || index >= size) return null;
  const removed = cluster(tiles, index).sort((a, b) => a - b);
  if (removed.length < 2) return null;
  const gone = new Set(removed);
  const next = new Array(size);
  const fresh = [];
  let id = Math.max(...tiles.map(t => t.id));
  for (let col = 0; col < COLS; col++) {
    let dest = size - COLS + col;
    for (let src = dest; src >= 0; src -= COLS) {
      if (gone.has(src)) continue;
      next[dest] = tiles[src];
      dest -= COLS;
    }
    for (let i = col; i <= dest; i += COLS) {
      next[i] = tile(++id, random);
      fresh.push(i);
    }
  }

  if (hint(next).length < 3) {
    // Удалена связная группа, значит новые фигуры тоже соприкасаются
    // через верхний ряд. Подбираем пару к соседу, старые фигуры не меняем.
    const first = fresh[pick(random, fresh.length)];
    const second = adjacent[first].find(i => fresh.includes(i));
    const third = adjacent[first].find(i => i !== second);
    next[first].kind = next[second].kind = next[third].kind;
  }
  return { tiles: next, removed };
}
