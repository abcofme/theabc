import test from 'node:test';
import assert from 'node:assert/strict';
import { arrive, buildings, changeIsland, toastHeat, inGold, campDraft } from '../src/features/path/island/progress.js';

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

test('Зефир можно снять в золотой зоне на прямом и обратном движении', () => {
  assert.equal(toastHeat(0),0);
  assert.equal(toastHeat(2),1);
  assert.equal(inGold(toastHeat(1.3)),true);
  assert.equal(inGold(toastHeat(2.7)),true);
  assert.equal(inGold(toastHeat(1.9)),false);
  assert.equal(inGold(toastHeat(4)),false);
});

test('В дневник переходят свои реплики, надиктованный текст и старый черновик, без ответа ИИ', () => {
  const messages=[{words:'Сначала',reply:'Вопрос'}, {words:'Потом',summary:'Догадка'}];
  assert.equal(campDraft('Запись',messages,' Ещё слова '),'Запись\n\nСначала\n\nПотом\n\nЕщё слова');
  assert.equal(campDraft('',[],' Просто текст '),'Просто текст');
});
