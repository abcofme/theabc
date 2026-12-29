import test from 'node:test';
import assert from 'node:assert/strict';
import { compareWeeks, periods } from '../src/features/billing/weeks.js';

test('две недели не пересекаются и не включают завтрашний день', () => {
  const today = '2027-01-03';
  assert.deepEqual(periods(today), [
    {start:'2026-12-21',end:'2026-12-27'}, {start:'2026-12-28',end:today},
  ]);
  const { weeks, pair } = compareWeeks([
    {date:'2026-12-20'}, {date:'2026-12-27',topic:'Работа',value:'Отдых'},
    {date:'2026-12-28',topic:'работа',value:' '},{date:today,topic:'  Работа',value:'Семья'},
    {date:'2027-01-04',topic:'Работа',value:'Отдых'},
  ], today);
  assert.deepEqual(weeks.map(w=>[w.count,w.marked.length]),[[1,1],[2,1]]);
  assert.equal(pair.earlier,'Отдых');
  assert.equal(pair.now,'Семья');
  assert.equal(pair.same,false);
});

test('без двух отмеченных недель сравнение не приписывает человеку пример', () => {
  const single = [{ date:'2026-12-30',topic:'Отдых',value:'Сон' }];
  assert.equal(compareWeeks(single,'2026-12-31').pair,undefined);
});
