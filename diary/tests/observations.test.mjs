import test from 'node:test';
import assert from 'node:assert/strict';
import { levels, pauseHistory, recentDays } from '../src/features/path/observations.js';

test('недельный дневник сохраняет пропуски, порядок и границу года', () => {
  const days = recentDays({ '2026-12-30': { energy: 4 } }, '2027-01-02');
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { day: '2026-12-27' });
  assert.equal(days[3].energy, 4);
  assert.equal(days[6].day, '2027-01-02');
});

test('уровни различают запись, результат шага и готовый отчёт', () => {
  assert.deepEqual(levels({}, []), [false, false, false, false, false]);
  assert.deepEqual(levels({ passed_tests: 1 }, [{ journey: { outcome: 'same' } }]), [true,true,true,false,false]);
  assert.deepEqual(levels({}, Array(5).fill({}), true), [false,true,true,true,false]);
  assert.deepEqual(levels({ intro: { has_report: true, has_entry: true } }, []), [false,true,false,true,true]);
});

test('вечер и следующее утро видны вместе даже на стыке недель и лет', () => {
  const rows = pauseHistory({
    '2026-12-31': { night: true, nightAction: 'Отложить почту' },
    '2027-01-01': { morning: 'Помню сон', night: true },
    '2027-01-03': { morning: 'Была прогулка', unloaded: true, pauseAction: 'Перенести встречу' },
    '2027-01-06': { morning: '  ', sleep: 2 },
    '2027-01-07': { night: true, nightAction: 'Записать дело', unloaded: true, pauseAction: 'Записать дело' },
    '2027-01-08': { morning: 'За пределами недели' },
  }, '2027-01-07');
  assert.deepEqual(rows, [
    { day: '2027-01-07', evening: { day: '2027-01-07', action: 'Записать дело' } },
    { day: '2027-01-03', pause: 'Перенести встречу' },
    { day: '2027-01-03', morning: 'Была прогулка', evening: null },
    { day: '2027-01-01', evening: { day: '2027-01-01', action: '' } },
    { day: '2027-01-01', morning: 'Помню сон', evening: { day: '2026-12-31', action: 'Отложить почту' } },
  ]);
});
