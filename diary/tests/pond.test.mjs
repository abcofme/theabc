import test from 'node:test';
import assert from 'node:assert/strict';
import { reflection, pondDraft } from '../src/features/path/pond/reflection.js';
import { home, leaves, hitLeaf, trajectory, jumpPoints } from '../src/features/path/pond/motion.js';

test('Четыре прыжка по любому пути дают целый рассказ и один шаг', () => {
  const paths = new Set();
  function visit(path) {
    const current = reflection(path);
    if (path.length === 4) {
      assert.ok(current.story && current.action);
      assert.doesNotMatch(current.story + current.action, /undefined|null/);
      paths.add(current.story + current.action);
      return;
    }
    assert.ok(current.question.endsWith('?'));
    assert.equal(new Set(current.labels).size, 3);
    current.labels.forEach((_, i) => visit([...path, i]));
  }
  visit([]);
  assert.equal(paths.size, 81);
});

test('От следующей кувшинки зависят и вопрос, и итог, и следующий шаг', () => {
  assert.notDeepEqual(reflection([0,1]),reflection([0,0]));
  const letter = reflection([0,1,1,1]);
  assert.match(letter.story, /разговор/);
  assert.match(letter.story, /обидно/);
  assert.match(letter.story, /Хочется, чтобы меня услышали/);
  assert.match(letter.action, /письмо/);
  assert.notEqual(letter.action,reflection([0,1,1,0]).action);
});

test('Слова из игры дополняют старый черновик, очки и интерфейс туда не попадают', () => {
  const entry=reflection([2,0,1,0]);
  assert.equal(pondDraft('Начало','  Свои слова\nещё строчка  ',entry),
    ['Начало','Свои слова\nещё строчка',entry.story,entry.action].join('\n\n'));
  assert.equal(pondDraft('',' ',entry),entry.story+'\n\n'+entry.action);
  assert.equal(pondDraft('Начало',' Только мои слова '),'Начало\n\nТолько мои слова');
});

test('Касания по всем листьям совпадают с целью, промах не выбирает ответ', () => {
  for (const free of [false,true]) {
    for(let i=0;i<80;i++) {
      const pads=leaves(i*0.15,free);
      pads.forEach((p,j)=>assert.equal(hitLeaf(p,pads),j));
      assert.equal(hitLeaf(home,pads),-1);
      assert.equal(hitLeaf({x:4,y:0.1},pads),-1);
    }
  }
});

test('Прыжок идёт по дуге, приземление и возврат камеры точно встают на место', () => {
  for (const leaf of leaves(2,false)) {
    assert.equal(trajectory(0,leaf).frog.y,home.y);
    assert.ok(trajectory(0.35,leaf).frog.height>2);
    const landing=trajectory(0.61,leaf).frog;
    assert.ok(Math.hypot(landing.x-leaf.x,landing.y-leaf.y)<1e-8);
    assert.equal(landing.height,0);
    assert.deepEqual(trajectory(1.05,leaf).frog,{ ...home,height:0 });
  }
});

test('Бонусы за серию золотых листьев не влияют на выбор в рассказе', () => {
  assert.deepEqual(jumpPoints(1,1,2),{ points:5,streak:3 });
  assert.deepEqual(jumpPoints(0,1,5),{ points:1,streak:0 });
  for (let i=0;i<3;i++) assert.equal(jumpPoints(i,-1,3).points,1);
});
