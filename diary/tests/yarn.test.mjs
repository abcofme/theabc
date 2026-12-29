import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMoment } from '../src/features/path/island/questions.js';
import { pattern, threads, heartsForDay } from '../src/features/path/yarn/thread.js';

const chat = ['chat','pair','silent','0','guess','hurt','4','clear','1','2'];
const task = ['task','work','done','0','proud','unknown','pride','1'];
const quiet = ['other','day','other','none','mixed','unknown','unknown','pause'];

test('Каждый ответ распутывает нить. На короткой и длинной ветке сердце завершается только с последним ответом', () => {
  for (const route of [chat, task, quiet]) {
    const rows = pattern(route);
    assert.equal(rows.at(-1).to, 1);
    for (const [i,row] of rows.entries()) {
      const prefix = route.slice(0,i);
      const { step } = inspectMoment(prefix);
      assert.equal(row.color, threads(step).find(c => c.id === route[i]).color);
      assert.equal(row.from, i ? rows[i-1].to : 0);
      assert.ok(row.from < row.to && row.to <= 1);
      assert.deepEqual(pattern(prefix), rows.slice(0,i));
    }
  }
});

test('Перевыбор ответа меняет узор, а предыдущие стежки сохраняются', () => {
  const changed = [...chat.slice(0,-1), '0'];
  assert.deepEqual(pattern(changed).slice(0,-1),pattern(chat).slice(0,-1));
  assert.notEqual(pattern(changed).at(-1).color,pattern(chat).at(-1).color);
});

test('Хранятся только целые сегодняшние сердечки, повреждённые или незаконченные маршруты пропускаются', () => {
  const saved = { day:'2026-12-29', hearts:[chat, ['none'], null, [], task.slice(0,3), quiet] };
  assert.deepEqual(heartsForDay(saved, saved.day), [chat,quiet]);
  assert.deepEqual(heartsForDay(saved, '2026-12-30'), []);
  assert.deepEqual(heartsForDay(null, saved.day), []);
});

test('на полигоне новое и прежнее сердечко можно открыть без оценок чувств', () => {
  const options = { withoutScores: true };
  const short = ['chat','pair','silent','0','guess','hurt','clear','1'];
  assert.deepEqual(pattern(chat, options), pattern(short, options));
  assert.equal(pattern(short, options).at(-1).to, 1);
  assert.equal(pattern(task, options).at(-1).to, 1);
});
