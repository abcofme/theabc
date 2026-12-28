import test from 'node:test';
import assert from 'node:assert/strict';
import { addGuideEntry, guideRoute, guideTarget, removeGuideEntry, withTestResult } from '../src/features/guide/route.js';
import { reportLock } from '../src/features/reports/reportHelpers.js';

function profileWith(...passed) {
  return {
    categories: [1, 2, 3, 4, 5].map(id => ({
      id, name: String(id),
      has_test_result: passed.includes(id) || passed.includes(10 + id),
      tests: [id, 10 + id].map(id => ({ id, passed: passed.includes(id) })),
    })),
  };
}

test('Семь шагов соответствуют сохранённым результатам, трём записям и готовому отчёту', () => {
  let profile = profileWith();
  let progress = { entries: [] };
  const path = () => guideRoute(profile, progress);
  const passed = id => {
    profile = withTestResult(profile, id);
    progress = { ...progress, lastTestId: id };
  };
  const write = id => { progress = addGuideEntry(progress, path(), id); };
  assert.equal(path().step, 1);
  write(1);
  assert.equal(progress.entries.length, 0);
  passed(4);
  assert.equal(path().step, 2);
  assert.equal(path().result.id, 4);
  write(101);
  assert.equal(path().step, 3);
  assert.equal(path().remaining, 2);
  assert.equal(path().candidates.some(t => t.id === 14), false);
  passed(1);
  write(102);
  assert.equal(path().step, 3);
  assert.equal(path().remaining, 1);
  passed(3);
  assert.equal(path().step, 4);
  write(103);
  assert.equal(path().step, 5);
  passed(2);
  assert.deepEqual(path().candidates.map(t => t.id), [5, 15]);
  assert.ok(reportLock(profile));
  passed(5);
  assert.equal(path().step, 6);
  assert.equal(reportLock(profile), null);
  write(104);
  assert.equal(path().step, 7);
  assert.equal(path().kind, 'report');
  assert.deepEqual(progress.entries.map(e => e.id), [101, 103, 104]);
  assert.equal(guideRoute(profile, { ...progress, reportId: 300 }).kind, 'done');
});

test('Два теста из одной категории не заменяют отсутствующую категорию', () => {
  const progress = { entries: [{ id: 21, passed: 1 }] };
  const route = guideRoute(profileWith(1, 11, 3), progress);
  assert.equal(route.remaining, 1);
  assert.equal(addGuideEntry(progress, route, 22), progress);
  assert.equal(route.candidates.some(t => [1, 11, 3, 13].includes(t.id)), false);
  assert.equal(guideRoute(profileWith(1, 11, 3, 4), progress).kind, 'entry');
});

test('С готовыми результатами пропустить предложенные тесты нельзя, пересдавать пройденные не нужно', () => {
  const profile = profileWith(1, 2, 3, 4, 5);
  let progress = { entries: [] };
  const initial = guideRoute(profile, progress);
  assert.equal(initial.kind, 'tests');
  assert.equal(addGuideEntry(progress, initial, 1), progress);
  const complete = profileWith(1, 2, 3, 4, 5, 11, 12, 13, 14, 15);
  for (const id of [1, 2, 3]) {
    const route = guideRoute(complete, progress);
    assert.equal(route.kind, 'entry');
    progress = addGuideEntry(progress, route, id);
  }
  assert.equal(guideRoute(complete, progress).kind, 'report');
});

test('Удаление записи и пересдача учитываются до заказа отчёта, повторный ответ не удваивает шаг', () => {
  const profile = profileWith(1, 2, 3, 4, 5, 11, 12, 13, 14, 15);
  const progress = { entries: [{ id: 8, passed: 1 }, { id: 9, passed: 3 }] };
  const route = guideRoute(profile, progress);
  assert.equal(addGuideEntry(progress, route, 8), progress);
  const ready = addGuideEntry(progress, route, 10);
  assert.equal(addGuideEntry(ready, route, 11), ready);
  assert.deepEqual(removeGuideEntry(ready, 10), progress);
  assert.equal(guideRoute(profileWith(1, 2, 3, 5), ready).kind, 'tests');
  assert.equal(guideRoute(profile, ready).kind, 'report');
});

test('Сохранённый тест отображается сразу, исходный профиль не меняется', () => {
  const profile = profileWith();
  const after = withTestResult(profile, 5);
  assert.equal(guideRoute(after, { entries: [], lastTestId: 5 }).step, 2);
  assert.deepEqual(profile, profileWith());
});

test('На шаге отчёта доступен только предложенный бонусный тест и только при нехватке листиков', () => {
  const profile = {
    ...profileWith(1, 2, 3, 4, 5), balance: 12, prices: { report: 61 },
    bonuses: [{ test_id: 1, amount: 5 }, { test_id: 11, done: true, amount: 6 }, { test_id: 12, amount: 7 }],
  };
  const progress = { entries: [{ id: 8, passed: 1 }, { id: 9, passed: 3 }, { id: 10, passed: 5 }] };
  const earn = () => guideTarget(guideRoute(profile, progress), null, null, 'earn');
  assert.deepEqual(earn(), { tab: 'tests', testId: 12, resume: true });
  assert.equal(guideTarget(guideRoute(profile, progress)).type, 'effective_reactions');
  profile.balance = 61;
  assert.equal(earn(), null);
  profile.balance = 10;
  profile.access_level = 'Premium';
  assert.equal(earn(), null);
});
