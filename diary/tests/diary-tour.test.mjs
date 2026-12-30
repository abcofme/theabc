import assert from 'node:assert/strict';
import test from 'node:test';
import { newReader, placement, steps } from '../src/features/tour/steps.js';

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

test('Короткий тур охватывает выбор темы, обе игры, первый тест, карту и отчёты', () => {
  assert.deepEqual(steps.map(step => step.id), ['topics','games','tests','map','reports']);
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
