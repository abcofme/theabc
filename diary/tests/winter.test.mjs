import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, format } from 'date-fns';
import { winterForDay } from '../src/features/winter/winter.js';

test('Оформление действует с 14 декабря по 14 января включительно только в этом сезоне', () => {
  for (const date of ['2025-12-31', '2026-12-13', '2027-01-15', '2027-12-14']) {
    assert.equal(winterForDay(date), null);
  }
  assert.equal(winterForDay('2026-12-31').id, 'clock');
  assert.equal(winterForDay('2027-01-01').id, 'pine');
});

test('Семь тем повторяются по кругу, вопрос за весь сезон не повторяется', () => {
  const days = Array.from({ length: 32 }, (_, i) => format(addDays(new Date(2026, 11, 14), i), 'yyyy-MM-dd'));
  const season = days.map(winterForDay);
  assert.equal(new Set(season.map(day => day.id)).size, 7);
  assert.equal(new Set(season.map(day => day.question)).size, days.length);
  season.forEach((day, i) => {
    assert.deepEqual(day, winterForDay(days[i]));
    assert.equal(day.id, season[i % 7].id);
    assert.match(day.question, /\?$/);
  });
});

test('на полигоне среда остаётся голубой, в основной версии сохранилась тема катка', () => {
  const day = '2026-12-30';
  assert.equal(winterForDay(day, '/test/').id, 'post');
  assert.equal(winterForDay(day, '/').id, 'rink');
  assert.equal(winterForDay(day, '/test/').question, winterForDay(day).question);
});
