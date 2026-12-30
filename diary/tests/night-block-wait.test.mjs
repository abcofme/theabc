import { test } from 'node:test';
import assert from 'node:assert/strict';
import { put, waitForAnswer } from '../src/features/path/night/blocks.js';

function setup(...indices) {
  const cells = Array.from({length:64}, (_,i)=>indices.includes(i) ? 0 : null);
  const piece = { id:0,w:1,h:1,shape:[[0,0]],color:2 };
  return {cells,hand:[piece,null,null],score:70,streak:1};
}

test('В ожидании ответа кубики остаются в ряду, без очков и новой раздачи',()=>{
  const board = setup(56,57,58,59,61,62,63);
  const move = put(board,0,4,7);
  const pending = waitForAnswer(board,0,move);
  assert.equal(pending.axis,'row');
  assert.equal(pending.index,7);
  assert.deepEqual(pending.full.cells.slice(-8),[0,0,0,0,2,0,0,0]);
  assert.equal(pending.full.score,70);
  assert.equal(pending.full.hand.filter(Boolean).length,0);
  assert.ok(board.hand[0]);
  assert.equal(board.cells[60],null);
  assert.equal(pending.board.hand.filter(Boolean).length,3);
  assert.equal(pending.board.score,130);
  assert.ok(pending.board.cells.every(v=>v===null));
});

test('Ответ открывается только на полном столбце, включая край поля',()=>{
  const board = setup(7,15,23,31,39,47,55);
  const move = put(board,0,7,7);
  const pending = waitForAnswer(board,0,move);
  assert.equal(pending.axis,'column');
  assert.equal(pending.index,7);
  assert.equal(waitForAnswer(board,0,put(board,0,6,7)),null);
  assert.equal(waitForAnswer(board,0,put(board,0,7,6)),null);
});

test('На пересечении двух линий выбираем длинную сторону фигуры и получаем один бонус',()=>{
  const board = setup(0,1,2,4,5,6,7,19,27,35,43,51,59);
  board.hand[0].h=2;
  board.hand[0].shape.push([0,1]);
  const pending=waitForAnswer(board,0,put(board,0,3,0));
  assert.equal(pending.axis,'column');
  assert.equal(pending.index,3);
  assert.equal(pending.lines,2);
  assert.equal(pending.cleared.length,15);
  assert.equal(pending.full.cells.filter(c=>c!==null).length,15);
  assert.equal(pending.board.score,70+10+160+15);
  assert.equal(pending.board.streak,2);
  assert.ok(pending.board.cells.every(v=>v===null));
});
