import test from 'node:test';
import assert from 'node:assert/strict';
import { arrive, buildings, changeIsland, finishMoment } from '../src/features/path/island/progress.js';

import { inspectMoment } from '../src/features/path/island/questions.js';

test('Остров хранит визиты по дням. Повторный вход не добавляет лишних дней', () => {
  const today=arrive(null,'2026-12-29');
  const next=arrive(today,'2026-12-30');
  assert.deepEqual(next.days,['2026-12-29','2026-12-30']);
  assert.deepEqual(arrive(next,'2026-12-30'),next);
});

test('Нельзя построить в долг, потратить дважды или потерять построенное при повторном входе', () => {
  const day='2026-12-29';
  const empty=arrive({sparks:-1,items:['fake']},day);
  assert.equal(changeIsland(empty,'cabin'),empty);
  let s={...empty,sparks:buildings.reduce((n,b)=>n+b.cost,0)};
  for(const item of buildings) {
    const next=changeIsland(s,item.id);
    assert.equal(next.sparks,s.sparks-item.cost);
    const hidden=changeIsland(next,item.id);
    assert.deepEqual(hidden.hidden,[item.id]);
    assert.deepEqual(changeIsland(arrive(hidden,day),item.id),next);
    s=next;
  }
  assert.equal(s.sparks,0);
  assert.deepEqual(s.items,buildings.map(b=>b.id));
  assert.deepEqual(arrive(s,'2026-12-30').items,s.items);
  assert.equal(changeIsland(s,'unknown'),s);
});


const conversation=['chat','pair','silent','0','guess','hurt','4','clear','1','2'];
const success=['task','work','done','0','proud','unknown','pride','1'];
const quiet=['other','day','other','none','mixed','unknown','unknown','pause'];

test('Догадка об игнорировании уточняется отдельно от самого факта и меняет следующий вопрос',()=>{
  const question=n=>inspectMoment(conversation.slice(0,n)).step;
  assert.equal(question(4).id,'evidence');
  assert.match(question(5).question,/догадк/);
  assert.match(question(7).question,/ответа/);
  assert.match(question(8).question,/сообщением/);
  const moment=inspectMoment(conversation);
  assert.equal(moment.step,null);
  assert.equal(moment.rows[2].label,'Мне не ответили');
  assert.equal(moment.rows[3].label,'«Меня игнорируют»');
  assert.equal(moment.rows[4].label,'Это догадка');
  assert.equal(moment.answers.then,'4');
  assert.equal(moment.answers.now,'2');
  assert.equal(inspectMoment([...conversation.slice(0,-1),'0']).answers.now,'0');
  assert.equal(inspectMoment([...conversation.slice(0,6),'0']),null);
});

test('Для радости, неопределённости и отказа от оценки нет обязательных вопросов о трудностях',()=>{
  assert.equal(inspectMoment(success.slice(0,4)).step.id,'feel');
  assert.match(inspectMoment(success.slice(0,-1)).step.question,/успехе/);
  assert.equal(inspectMoment(success).step,null);
  assert.equal(inspectMoment(quiet).step,null);
  assert.equal(inspectMoment(quiet).answers.then,undefined);
  assert.equal(inspectMoment([...success.slice(0,3),'own']).step.id,'feel');
  assert.equal(inspectMoment([...success.slice(0,3),'own','guess']),null);
});

test('Каждый контекст, событие и мысль имеют достижимый финал без ввода текста',()=>{
  const options=route=>{
    const q=inspectMoment(route).step;
    const items=[...q.choices,...q.more];
    assert.equal(items.length,new Set(items.map(o=>o.id)).size);
    return items.map(o=>o.id);
  };
  for (const topic of options([])) for (const place of options([topic])) {
    for (const event of options([topic,place])) for (const thought of options([topic,place,event])) {
      const route=[topic,place,event,thought];
      while (inspectMoment(route).step) {
        assert.ok(route.length<12);
        route.push(options(route)[0]);
      }
      assert.equal(inspectMoment(route).step,null);
    }
  }
});

test('Только завершённый разбор даёт искры. Отпущенный момент не сохраняется',()=>{
  const day='2026-12-29';
  const empty=arrive({sparks:1,items:['boat']},day);
  assert.equal(finishMoment(empty,conversation.slice(0,-1),true),empty);
  const kept=finishMoment(empty,conversation,true);
  const left=finishMoment(kept,success,false);
  assert.equal(kept.sparks,4);
  assert.equal(left.sparks,7);
  assert.deepEqual(left.lanterns,[conversation]);
  assert.deepEqual(arrive({...left,lanterns:[null,[],['bad'],conversation]},day),left);
  const tomorrow=arrive(left,'2026-12-30');
  assert.deepEqual(tomorrow.lanterns,[]);
  assert.equal(tomorrow.sparks,left.sparks);
  assert.deepEqual(tomorrow.items,['boat']);
});

test('на полигоне от чувства переходим к желанию, от действия сразу к итогам', () => {
  const inspect = route => inspectMoment(route, { withoutScores: true });
  const short = ['chat','pair','silent','0','guess','hurt','clear','1'];
  assert.equal(inspect(short.slice(0,6)).step.id, 'wish');
  assert.equal(inspect(short.slice(0,-1)).step.id, 'action');
  assert.equal(inspect(short).step, null);
  assert.equal(inspect(quiet).step, null);
  assert.deepEqual(inspect(conversation).rows, inspect(short).rows);
  assert.equal(inspect(conversation).answers.then, undefined);
  assert.equal(inspect(conversation).answers.now, undefined);
  assert.equal(inspect(success).step, null);
  assert.equal(inspect(success).answers.then, undefined);
});
