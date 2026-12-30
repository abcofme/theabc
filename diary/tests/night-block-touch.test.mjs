import test from 'node:test';
import assert from 'node:assert/strict';
import { anchor, cellUnderPointer, locate } from '../src/features/path/night/blockTouch.js';
import { SIZE, newBoard, put } from '../src/features/path/night/blocks.js';

const empty = () => Array(SIZE * SIZE).fill(null);
const pair = { w:2, h:1, shape:[[0,0],[1,0]] };

test('Координаты поля учитывают его положение и размер на экране', () => {
  const box = {left:15, top:70, width:320, height:320};
  const point = cellUnderPointer({clientX:55, clientY:90}, box);
  assert.deepEqual(point, {x:1, y:.5});
  assert.deepEqual(locate(empty(), pair, point, false).target, {x:0, y:0});
});

test('Палец держит фигуру выше касания и дотягивается до углов', () => {
  const cells = empty();
  assert.deepEqual(locate(cells, pair, {x:4,y:5.9}, true).target, {x:3,y:4});
  assert.deepEqual(locate(cells, pair, {x:0,y:.3}, true).target, {x:0,y:0});
  assert.deepEqual(locate(cells, pair, {x:8,y:8.9}, true).target, {x:6,y:7});
  for (const point of [{x:-2,y:4},{x:9,y:2},{x:4,y:-1},{x:4,y:10}]) {
    assert.equal(locate(cells, pair, point, true).target, null);
  }
});

test('Занятая клетка не переносит фигуру на другой конец поля', () => {
  const cells = empty();
  cells[0] = 0;
  assert.equal(locate(cells, pair, {x:1,y:.5}, false).target, null);
  assert.equal(locate(cells, pair, {x:1,y:1}, true).target, null);
  assert.equal(anchor(cells, pair, 0), null);
  assert.deepEqual(anchor(cells, pair, 63), {x:6,y:7});
  assert.deepEqual(cells.slice(1), empty().slice(1));
});

test('Достаточно коснуться любой пустой клетки нижнего ряда для сборки линии', () => {
  for (const n of [.1,.45,.6,.77,.97]) {
    const b = newBoard(()=>n);
    const gap = b.cells.flatMap((v,i)=>v===null && i>=56 ? [i] : []);
    const slot = b.hand.findIndex(p=>p.w===gap.length && p.h===1);
    for(const i of gap) {
      const {x,y} = anchor(b.cells, b.hand[slot], i);
      assert.equal(y,7);
      assert.ok(put(b,slot,x,y).lines);
    }
  }
});

test('В углах можно поставить только фигуру, которая покрывает выбранную клетку', () => {
  const elbow = {w:2,h:2,shape:[[1,1],[1,0],[0,1]]};
  assert.equal(anchor(empty(),elbow,0),null);
  assert.deepEqual(anchor(empty(),elbow,1),{x:0,y:0});
  assert.deepEqual(anchor(empty(),elbow,63),{x:6,y:6});
});
