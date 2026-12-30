export const SIZE = 8;
const rows = Array.from({ length: SIZE }, (_, y) =>
  Array.from({ length: SIZE }, (_, x) => y * SIZE + x));
const lines = [...rows, ...rows.map((_, x) => rows.map(row => row[x]))];

const roll = (length, random) => Math.min(length - 1, Math.floor(random() * length));
const pick = (items, random) => items[roll(items.length, random)];

function shape(...pattern) {
  const cells = pattern.flatMap((row, y) => [...row].flatMap((mark, x) => mark === '#' ? [[x, y]] : []));
  return { w:pattern[0].length, h:pattern.length, shape:cells };
}

// Ориентация задана в лотке. Поворачивать фигуру во время перетаскивания не нужно.
function turns(piece, count) {
  const result = [];
  for (let i = 0; i < count; i++) {
    result.push(piece);
    const { w, h, shape } = piece;
    piece = { w:h, h:w, shape:shape.map(([x, y]) => [h - 1 - y, x]) };
  }
  return result;
}

const patterns = [
  shape('#'), shape('##', '##'), shape('.#.', '###', '.#.'),
  ...turns(shape('##'), 2), ...turns(shape('###'), 2), ...turns(shape('####'), 2),
  ...turns(shape('##', '#.'), 4), ...turns(shape('###', '.#.'), 4),
  ...turns(shape('###', '#..'), 4), ...turns(shape('###', '..#'), 4),
  ...turns(shape('.##', '##.'), 2), ...turns(shape('##.', '.##'), 2),
  ...turns(shape('#.#', '###'), 4), ...turns(shape('###', '#..', '#..'), 4),
];

function fits(cells, piece, x, y) {
  return piece.shape.every(([dx, dy]) => cells[(y + dy) * SIZE + x + dx] === null);
}

function positions(piece, x, y) {
  return piece.shape.map(([dx, dy]) => (y + dy) * SIZE + x + dx);
}

export function preview(cells, piece, x, y) {
  if (!piece || !Number.isInteger(x) || !Number.isInteger(y) ||
    x < 0 || y < 0 || x + piece.w > SIZE || y + piece.h > SIZE || !fits(cells, piece, x, y)) return null;
  const placed = positions(piece, x, y);
  // Считаем оба направления до очистки. В точке пересечения исчезает один кубик.
  const complete = lines.filter(line => line.every(i => cells[i] !== null || placed.includes(i)));
  return { placed, cleared:[...new Set(complete.flat())], lines:complete.length };
}

function moves(cells, pieces) {
  const result = [];
  pieces.forEach((piece, slot) => {
    if (!piece) return;
    for (let y = 0; y <= SIZE - piece.h; y++) {
      for (let x = 0; x <= SIZE - piece.w; x++) {
        if (fits(cells, piece, x, y)) result.push({ slot, x, y, placed:positions(piece, x, y) });
      }
    }
  });
  return result;
}

function gaps(cells) {
  return lines.map(line => line.filter(i => cells[i] === null)).sort((a,b) => a.length - b.length);
}

// Если за один ход линию собрать нельзя, ищем две неперекрывающиеся
// фигуры, закрывающие все просветы. Каждая пара проверяется на исходном поле.
function pair(holes, options, sameSlot) {
  for (const line of holes) {
    const near = options.filter(m => m.placed.some(i => line.includes(i)));
    for (const a of near) {
      const rest = line.filter(i => !a.placed.includes(i));
      if (rest.length > 4) continue;
      const b = near.find(m => (sameSlot || m.slot !== a.slot) &&
        rest.every(i => m.placed.includes(i)) && !m.placed.some(i => a.placed.includes(i)));
      if (b) return [a, b];
    }
  }
  return null;
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = roll(i + 1, random);
    [items[i],items[j]] = [items[j],items[i]];
  }
  return items;
}

function deal(cells, base, random, starter) {
  const options = moves(cells, patterns);
  const available = [...new Set(options.map(m => patterns[m.slot]))];
  const chosen = [];
  if (starter) chosen.push(patterns.find(p => p.h === 1 && p.w === starter));
  else {
    const holes = gaps(cells);
    const wins = options.filter(m => holes.some(line => line.every(i => m.placed.includes(i))));
    if (wins.length) chosen.push(patterns[pick(wins, random).slot]);
    else {
      const next = pair(holes, shuffle(options, random), true);
      if (next) chosen.push(...next.map(m => patterns[m.slot]));
    }
  }
  // Даже если остались только отдельные пустые клетки, одиночный кубик
  // подходит всегда. Не пытаемся угадать подходящую фигуру в случайном цикле.
  while (chosen.length < 3) {
    const other = available.filter(p => !chosen.includes(p));
    const medium = other.filter(p => p.shape.length >= 3 && p.shape.length <= 4);
    chosen.push(pick(medium.length && random() < .72 ? medium : other.length ? other : available, random));
  }
  const colors = shuffle([0,1,2,3,4,5], random);
  return shuffle(chosen, random).map((piece,i) => ({ ...piece, color:colors[i], id:base + i }));
}

const starts = [
  ['........','......44','1.....4.','11......','....55..','..2.555.','222...33','222...33'],
  ['........','11......','.1....44','......4.','...55.4.','.2.5...3','22....33','222..333'],
  ['........','........','44....11','4.....1.','...55...','2...55.3','22.....3','222...33'],
];

export function newBoard(random = Math.random) {
  const start = pick(starts, random);
  const colors = shuffle([0,1,2,3,4,5], random);
  const flip = random() < .5;
  const cells = start.flatMap(row => {
    const values = [...row].map(c => c === '.' ? null : colors[Number(c)-1]);
    return flip ? values.reverse() : values;
  });
  const gap = rows.at(-1).filter(i => cells[i] === null).length;
  return { cells, hand:deal(cells, 0, random, gap), score:0, streak:0 };
}

export function put(board, slot, x, y, random = Math.random) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= board.hand.length) return null;
  const piece = board.hand[slot];
  const move = preview(board.cells, piece, x, y);
  if (!move) return null;
  const cells = board.cells.slice();
  for (const i of move.placed) cells[i] = piece.color;
  for (const i of move.cleared) cells[i] = null;
  let hand = board.hand.slice();
  hand[slot] = null;
  const exhausted = !hand.some(Boolean);
  const refreshed = !exhausted && !moves(cells, hand).length;
  if (refreshed || exhausted) {
    const lastId = Math.max(...board.hand.map(p => p?.id ?? -1));
    hand = deal(cells, 3 * (1 + Math.floor(lastId / 3)), random);
  }
  const streak = move.lines ? board.streak + 1 : 0;
  const points = 5 * move.placed.length + 40 * move.lines ** 2 + 15 * Math.max(0, streak - 1);
  return { ...move, board:{ cells, hand, score:board.score + points, streak }, points, refreshed };
}

export function suggestion(board) {
  const options = moves(board.cells, board.hand);
  if (!options.length) return null;
  const holes = gaps(board.cells);
  // Сначала несколько линий, затем одна, затем подготовка следующего хода.
  // При равенстве предпочитаем фигуру, заполняющую наиболее плотные ряды.
  let best = null, max = -1;
  for (const move of options) {
    let value = 0;
    for (const line of holes) {
      let filled = 0;
      for (const i of move.placed) if (line.includes(i)) filled++;
      if (filled === line.length) value += 1000;
      value += filled * (SIZE + filled - line.length);
    }
    if (value > max) { best = move; max = value; }
  }
  if (max < 1000) best = pair(holes, options, false)?.[0] ?? best;
  return { slot:best.slot, x:best.x, y:best.y };
}

// При комбо отвечаем один раз, на линии с наибольшим числом новых кубиков.
// Счёт, следующая раздача и удаление всех линий уже рассчитаны в move.
// До ответа показываем отдельный снимок поля, не изменяя состояние партии.
export function waitForAnswer(board, slot, move) {
  if (!move?.lines) return null;
  const cells = board.cells.slice();
  for (const i of move.placed) cells[i] = board.hand[slot].color;
  let primary, most = 0;
  lines.forEach((line, n) => {
    if (!line.every(i => cells[i] !== null)) return;
    const added = line.filter(i => move.placed.includes(i)).length;
    if (added > most) {
      most = added;
      primary = n;
    }
  });
  const hand = board.hand.slice();
  hand[slot] = null;
  return { ...move, axis:primary < SIZE ? 'row' : 'column', index:primary % SIZE,
    full:{ ...board, cells, hand } };
}
