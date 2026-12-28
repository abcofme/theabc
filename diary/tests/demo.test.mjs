import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApi } from '../src/features/guide/demoApi.js';
import { demoPlan } from '../src/features/guide/mode.js';
import { guideRoute, addGuideEntry } from '../src/features/guide/route.js';
import { stories } from '../src/features/guide/demoStories.js';

const today = '2026-12-28';

test('Все семь прямых ссылок открывают согласованные этапы истории Анны', () => {
  for (let step = 1; step <= 7; step++) {
    const api = createDemoApi(step, today);
    const plan = demoPlan(step);
    const route = guideRoute(api('/api/profile'), plan);
    assert.equal(route.step, step);
    assert.equal(route.kind, ['tests', 'entry', 'tests', 'entry', 'tests', 'entry', 'done'][step - 1]);
    assert.deepEqual(api('/api/diary/overview').entries.map(e => e.id), plan.entries.map(e => e.id));
    if (step === 7) assert.equal(api('/api/reports')[0].id, route.reportId);
  }
});

test('Все 20 тестов открываются целиком, поддерживают готовые ответы и пересдачу без второго бонуса', () => {
  const api = createDemoApi(1, today);
  const items = api('/api/profile').categories.flatMap(c => c.tests);
  assert.equal(items.length, 20);
  for (const { id } of items) {
    const url = `/api/tests/${id}`;
    const { questions, demoAnswers } = api(url);
    assert.equal(questions.length, 20);
    const submit = () => api(`${url}/submit`, 'POST', { answer_ids: demoAnswers });
    const data = submit();
    assert.match(data.result, /Результат Анны/);
    assert.doesNotMatch(data.result, /undefined/);
    assert.equal(submit().saved, false);
    api(`${url}/progress`, 'DELETE');
    assert.equal(submit().bonus_amount, 0);
  }
  assert.equal(api('/api/profile').passed_tests, 20);
});

test('Из пустого демо через пять тестов и три записи получается тот же отчёт, что по ссылке', () => {
  const api = createDemoApi(1, today);
  const profile = () => api('/api/profile');
  let progress = demoPlan(1);
  const route = () => guideRoute(profile(), progress);
  for (let n = 0; n < 3; n++) {
    const group = n ? 2 : 1;
    for (let i = 0; i < group; i++) {
      const id = route().candidates[0].id;
      const path = `/api/tests/${id}`;
      assert.equal(api(`${path}/submit`, 'POST', { answer_ids: api(path).demoAnswers }).saved, true);
      progress = { ...progress, lastTestId: id };
    }
    assert.equal(route().kind, 'entry');
    const { id } = api('/api/diary', 'POST', { date: today, text: profile().demoEntries[n] });
    const entry = api(`/api/diary/${id}`);
    assert.match(entry.portrait_match_explanation, /## Зеркало/);
    assert.ok(entry.portrait_match_explanation.includes(stories[n].mirror));
    progress = addGuideEntry(progress, route(), id);
  }
  assert.equal(route().kind, 'report');
  assert.equal(profile().passed_tests, 5);
  assert.equal(api('/api/reports/entries-count?period=all').count, 3);
  const report = api('/api/reports/generate', 'POST', { report_type: 'effective_reactions', period: 'all', today });
  assert.equal(report.content, createDemoApi(7, today)('/api/reports')[0].content);
  for (const item of stories) assert.ok(report.content.includes(item.title));
});

test('Период, исправления, удаления и остаток листиков изолированы в пределах экземпляра демо', () => {
  const api = createDemoApi(7, today);
  const original = createDemoApi(7, today);
  const params = { report_type: 'energy', period: 'custom', start_date: today, today };
  assert.equal(api(`/api/reports/entries-count?period=custom&start_date=${today}`).count, 1);
  const report = api('/api/reports/generate', 'POST', params);
  assert.ok(report.content.includes(stories[2].energy));
  assert.ok(!report.content.includes(stories[0].energy));
  api('/api/diary/1', 'PATCH', { text: 'Изменённый пример' });
  assert.equal(api('/api/diary/1').event, 'Изменённый пример');
  api('/api/diary/2', 'DELETE');
  assert.equal(api('/api/diary/overview').entries.length, 2);
  assert.equal(original('/api/diary/overview').entries.length, 3);
  assert.notEqual(original('/api/profile').balance, api('/api/profile').balance);
  assert.equal(original('/api/profile').payments_enabled, false);
  assert.throws(() => api('/api/auth/session'));
  assert.throws(() => api('/api/subscription/buy', 'POST'));
});
