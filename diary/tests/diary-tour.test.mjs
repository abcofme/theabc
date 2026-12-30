import assert from 'node:assert/strict';
import test from 'node:test';
import { lesson, milestones, newReader, placement, steps } from '../src/features/tour/steps.js';

const profile = { intro:{has_entry:false}, categories:[{tests:[{passed:false}]}] };

test('Знакомство предлагается чистому профилю один раз, без вмешательства в начатый путь', () => {
  assert.equal(newReader(profile, {}), true);
  for (const previous of [{tourSeen:true}, {guideHidden:true}, {quest:{stage:'thought'}}]) {
    assert.equal(newReader(profile, previous), false);
  }
  for (const previous of [{has_entry:true}, {has_report:true}, {first_answer_at:'2026-12-30'}]) {
    assert.equal(newReader({...profile, intro:{...profile.intro, ...previous}}, {}), false);
  }
  assert.equal(newReader({...profile, categories:[{tests:[{passed:true}]}]}, {}), false);
  assert.equal(newReader({...profile, intro:undefined}, {}), false);
});

test('Три подсказки следуют за экранами дневника, в том числе при возврате', () => {
  assert.deepEqual(milestones.map(item => item.title), ['Тема', 'Мысль', 'Шаг']);
  const path = ['start','thought','pause','thought','pause','insight'];
  assert.deepEqual(path.map(stage => lesson(stage).index), [0,1,2,1,2,3]);
  assert.match(lesson('insight').copy, /Сразу в дневник/);
  for (const stage of [null,'record','quiz','answer','return','week']) assert.equal(lesson(stage), undefined);
});

test('При повторном запуске вне знакомства доступен обзор дневника, игр, тестов, карты и отчётов', () => {
  assert.deepEqual(steps.map(step => step.id), ['diary','games','tests','map','reports']);
});

test('Подсказка не закрывает кнопку и учитывает края экрана', () => {
  const frame = {left:12,right:308,top:32,bottom:540};
  for (const spot of [
    {left:3,right:94,top:470,bottom:538},
    {left:227,right:317,top:35,bottom:97},
    {left:25,right:295,top:160,bottom:320},
  ]) {
    const box = placement(spot, frame, 296, 225);
    const bottom = box.top + Math.min(box.free,225);
    assert.ok(box.left >= frame.left && box.left + 296 <= frame.right);
    assert.ok(box.top >= frame.top && bottom <= frame.bottom);
    assert.ok(box.above ? bottom < spot.top : box.top > spot.bottom);
    assert.ok(box.left + box.arrow >= spot.left && box.left + box.arrow <= spot.right);
  }
});
