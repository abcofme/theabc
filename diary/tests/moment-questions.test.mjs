import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMoment } from '../src/features/path/yarn/questions.js';

const legacy = route => inspectMoment(route, { withoutScores: false });
const conversation=['chat','pair','silent','0','guess','hurt','4','clear','1','2'];
const success=['task','work','done','0','proud','unknown','pride','1'];
const quiet=['other','day','other','none','mixed','unknown','unknown','pause'];

test('Догадка об игнорировании уточняется отдельно от самого факта и меняет следующий вопрос',()=>{
  const question=n=>legacy(conversation.slice(0,n)).step;
  assert.equal(question(4).id,'evidence');
  assert.match(question(5).question,/догадк/);
  assert.match(question(7).question,/ответа/);
  assert.match(question(8).question,/сообщением/);
  const moment=legacy(conversation);
  assert.equal(moment.step,null);
  assert.equal(moment.rows[2].label,'Мне не ответили');
  assert.equal(moment.rows[3].label,'«Меня игнорируют»');
  assert.equal(moment.rows[4].label,'Это догадка');
  assert.equal(moment.answers.then,'4');
  assert.equal(moment.answers.now,'2');
  assert.equal(legacy([...conversation.slice(0,-1),'0']).answers.now,'0');
  assert.equal(legacy([...conversation.slice(0,6),'0']),null);
});

test('Для радости, неопределённости и отказа от оценки нет обязательных вопросов о трудностях',()=>{
  assert.equal(inspectMoment(success.slice(0,4)).step.id,'feel');
  assert.match(legacy(success.slice(0,-1)).step.question,/успехе/);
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

test('От чувства переходим к желанию, от действия сразу к итогам', () => {
  const short = ['chat','pair','silent','0','guess','hurt','clear','1'];
  assert.equal(inspectMoment(short.slice(0,6)).step.id, 'wish');
  assert.equal(inspectMoment(short.slice(0,-1)).step.id, 'action');
  assert.equal(inspectMoment(short).step, null);
  assert.equal(inspectMoment(quiet).step, null);
  assert.deepEqual(inspectMoment(conversation).rows, inspectMoment(short).rows);
  assert.equal(inspectMoment(conversation).answers.then, undefined);
  assert.equal(inspectMoment(conversation).answers.now, undefined);
  assert.equal(inspectMoment(success).step, null);
  assert.equal(inspectMoment(success).answers.then, undefined);
});
