import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, newBoard, preview, put, suggestion } from '../src/features/path/night/blocks.js';

const generator = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32;
const tiny = { id:0, color:0, w:1, h:1, shape:[[0,0]] };
const pair = { id:1, color:1, w:2, h:1, shape:[[0,0],[1,0]] };
const corner = { id:2, color:2, w:2, h:2, shape:[[1,0],[0,1],[1,1]] };
function blank() {
  return { cells:Array(64).fill(null), hand:[tiny,pair,corner], score:0, streak:0 };
}

function checkHand(board) {
  assert.equal(board.hand.length, 3);
  assert.equal(new Set(board.hand.map(p => p.id)).size, 3);
  assert.equal(new Set(board.hand.map(p => p.color)).size, 3);
  for (const piece of board.hand) {
    assert.ok(piece.shape.length >= 1 && piece.shape.length <= 5 && piece.w <= 4 && piece.h <= 4);
    assert.ok(piece.color >= 0 && piece.color < 6);
    assert.equal(new Set(piece.shape.map(c => c.join())).size, piece.shape.length);
    for (const [axis,size] of [[0,piece.w],[1,piece.h]]) {
      const coords = piece.shape.map(c => c[axis]);
      assert.equal(Math.min(...coords), 0);
      assert.equal(Math.max(...coords), size-1);
    }
    assert.ok(board.cells.some((_,i) => preview(board.cells,piece,i%SIZE,Math.floor(i/SIZE))));
  }
}

test('В начале вечера можно сразу заполнить нижний ряд. Начальные тройки разнообразны', () => {
  const layouts = new Set();
  for (const random of [() => 0, () => .999, ...Array.from({ length:100 }, (_,i) => generator(i*497))]) {
    const board = newBoard(random);
    assert.equal(SIZE,8);
    assert.equal(board.cells.length,64);
    assert.ok(board.cells.filter(c => c!==null).length < 32);
    checkHand(board);
    assert.equal(new Set(board.hand.map(p => JSON.stringify(p.shape))).size,3);
    const { slot,x,y } = suggestion(board);
    assert.ok(put(board,slot,x,y,random).lines >= 1);
    assert.ok(board.hand.some(piece => piece.h === 1 &&
      board.cells.slice(-8).some((_,x) => preview(board.cells,piece,x,7)?.lines)));
    layouts.add(board.cells.join());
  }
  assert.ok(layouts.size > 70);
});

test('Запрещены перекрытия, потерянные фигуры, переносы за край и нецелые координаты', () => {
  const board = blank();
  board.cells[54] = 0;
  board.hand[0] = null;
  const before = structuredClone(board);
  for (const bad of [NaN, -1, 1.5, 8, '2', null, undefined]) {
    assert.equal(put(board,bad,0,0),null);
    assert.equal(preview(board.cells,corner,bad,0),null);
    assert.equal(put(board,1,1,bad),null);
  }
  assert.equal(put(board,0,0,0),null);
  assert.equal(put(board,1,6,6),null);
  assert.equal(put(board,2,7,0),null);
  assert.equal(put(board,1,7,0),null);
  assert.equal(put(board,2,0,7),null);
  // Уголок свободно обходит занятый левый верхний угол.
  assert.deepEqual(preview(board.cells,corner,6,6),{ placed:[55,62,63], cleared:[], lines:0 });
  assert.deepEqual(board,before);
});

test('При пересечении ряда и столбца обе линии засчитываются, остаются неподвижные кубики', () => {
  const board = blank();
  for (let i=1;i<8;i++) board.cells[i] = board.cells[i*8] = 0;
  board.cells[21] = 4;
  const before = structuredClone(board);
  const move = put(board,0,0,0);
  assert.deepEqual(suggestion(board),{ slot:0,x:0,y:0 });
  assert.equal(move.lines,2);
  assert.deepEqual(move.placed,[0]);
  assert.equal(move.cleared.length,15);
  assert.equal(new Set(move.cleared).size,15);
  assert.deepEqual(move.board.cells,blank().cells.with(21,4));
  assert.deepEqual(move.board.hand,[null,pair,corner]);
  assert.deepEqual(board,before);
  board.cells[8] = null;
  const one = put(board,0,0,0);
  assert.equal(one.lines,1);
  assert.ok(move.points > 2*one.points);
  board.streak = 1;
  const again = put(board,0,0,0);
  assert.ok(again.points > one.points);
  assert.equal(again.board.streak,2);
  assert.equal(put(again.board,1,2,2).board.streak,0);
});

test('Три слота расходуются в произвольном порядке, новая тройка выдаётся целиком с новыми id', () => {
  const a=put(blank(),2,0,0);
  const b=put(a.board,0,4,0);
  assert.deepEqual(b.board.hand,[null,pair,null]);
  const c=put(b.board,1,0,2,()=>0);
  assert.equal(c.refreshed,false);
  assert.ok(c.board.hand.every(p=>p.id>2));
  checkHand(c.board);
  assert.equal(c.board.score,a.points+b.points+c.points);
});

test('Новая тройка после полной очистки поля позволяет собрать линию двумя ходами', () => {
  const board=blank();
  board.cells.fill(1,1,8);
  board.hand=[tiny,null,null];
  const {board:empty}=put(board,0,0,0,()=>0);
  assert.ok(empty.cells.every(c=>c===null));
  const step = current => {
    const {slot,x,y}=suggestion(current);
    return put(current,slot,x,y,()=>0);
  };
  const first=step(empty);
  assert.equal(first.lines,0);
  assert.equal(step(first.board).lines,1);
});

test('Тупик заменяет только лоток, не сбрасывая поле и очки', () => {
  const board=blank();
  board.score=190;
  board.cells=board.cells.map((_,i)=>(i%8+Math.floor(i/8))%2 ? 1 : null);
  const result=put(board,0,0,0,()=>.999);
  assert.equal(result.refreshed,true);
  checkHand(result.board);
  assert.deepEqual(result.board.cells,board.cells.with(0,0));
  assert.equal(result.board.score,190+result.points);
  assert.equal(suggestion({...board,hand:[null,pair,corner]}),null);
});

test('Длинная серия произвольных ходов и подсказок всегда оставляет допустимый ход', () => {
  for (const random of [() => 0, () => .999, generator(391)]) {
    let board=newBoard(random);
    for (let i=0;i<180;i++) {
      const before=structuredClone(board);
      const hint=suggestion(board);
      assert.ok(hint);
      const moves=[];
      for (let slot=0;slot<3;slot++) for (let y=0;y<8;y++) for (let x=0;x<8;x++) {
        const trial=preview(board.cells,board.hand[slot],x,y);
        if (trial) moves.push({slot,x,y,...trial});
      }
      const guided=preview(board.cells,board.hand[hint.slot],hint.x,hint.y);
      assert.equal(guided.lines,Math.max(...moves.map(m=>m.lines)));
      const {slot,x,y}=i%5 ? moves[Math.floor(random()*moves.length)] : hint;
      const move=put(board,slot,x,y,random);
      assert.deepEqual(board,before);
      const expected=board.cells.slice();
      for (const index of move.placed) expected[index]=board.hand[slot].color;
      for (const index of move.cleared) expected[index]=null;
      assert.deepEqual(move.board.cells,expected);
      board=move.board;
      assert.ok(board.cells.every(c=>c===null || (Number.isInteger(c) && c>=0 && c<6)));
      if (board.hand.every(Boolean)) checkHand(board);
    }
  }
});
