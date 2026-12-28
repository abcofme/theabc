import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApi } from '../src/features/guide/demoApi.js';
import { readDeepLink } from '../src/navigation/routes.js';
import { guideRoute, guideTarget, addGuideEntry, reviewGuideEntry } from '../src/features/guide/route.js';
import { stories } from '../src/features/guide/demoStories.js';

const today = '2026-12-28';

test('Шаг, вкладка и параметры Telegram не открывают посторонние экраны во время обучения', () => {
  for (const mode of ['1', 'personal']) {
    for (const link of ['step=7', 'tab=reports&report=3', 'tab=profile&section=settings', 'tab=diary', 'page=billing']) {
      assert.deepEqual(readDeepLink(`?guide=${mode}&${link}`, 'billing'), { tab: 'tests', id: 0 });
    }
  }
  const api = createDemoApi(today);
  assert.equal(guideRoute(api('/api/profile'), { entries: [] }).step, 1);
  assert.deepEqual(api('/api/diary/overview').entries, []);
  assert.deepEqual(api('/api/reports'), []);
});

test('Все 20 тестов открываются целиком, поддерживают готовые ответы и пересдачу без второго бонуса', () => {
  const api = createDemoApi(today);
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

test('Демо открывает по одному тесту и требует открыть «Зеркало» после каждой из трёх записей', () => {
  const api = createDemoApi(today);
  const profile = () => api('/api/profile');
  let progress = { entries: [] };
  const route = () => guideRoute(profile(), progress);
  const target = () => guideTarget(route(), null, today);
  const expected = [6, 12, 8, 16, 5];
  for (let n = 0; n < 3; n++) {
    const group = n ? 2 : 1;
    for (let i = 0; i < group; i++) {
      const id = expected.shift();
      assert.equal(route().step, n * 2 + 1);
      assert.deepEqual(target(), { tab: 'tests', testId: id, resume: false });
      const path = `/api/tests/${id}`;
      assert.equal(api(`${path}/submit`, 'POST', { answer_ids: api(path).demoAnswers }).saved, true);
      progress = { ...progress, lastTestId: id };
    }
    assert.equal(route().kind, 'entry');
    assert.equal(target().tab, 'diary');
    assert.ok(target().question);
    const { id, analysis_started } = api('/api/diary', 'POST', { date: today, text: profile().demoEntries[n] });
    const entry = api(`/api/diary/${id}`);
    assert.match(entry.portrait_match_explanation, /## Зеркало/);
    assert.ok(entry.portrait_match_explanation.includes(stories[n].mirror));
    progress = addGuideEntry(progress, route(), id, analysis_started);
    assert.equal(route().kind, 'review');
    assert.equal(route().step, n * 2 + 2);
    assert.deepEqual(target(), { tab: 'diary' });
    assert.equal(reviewGuideEntry(progress, id - 1), progress);
    assert.equal(addGuideEntry(progress, route(), id + 1), progress);
    progress = reviewGuideEntry(progress, id);
  }
  assert.equal(route().kind, 'report');
  assert.equal(profile().passed_tests, 5);
  assert.equal(api('/api/reports/entries-count?period=all').count, 3);
  const report = api('/api/reports/generate', 'POST', { report_type: 'effective_reactions', period: 'all', today });
  assert.deepEqual(target(), { tab: 'profile', section: 'reports', type: 'effective_reactions' });
  progress.reportId = report.id;
  assert.deepEqual(target(), { tab: 'profile', section: 'reports', report: report.id });
  for (const item of stories) assert.ok(report.content.includes(item.title));
});

test('Период, исправления, удаления и остаток листиков изолированы в пределах экземпляра демо', () => {
  const api = createDemoApi(today);
  const original = createDemoApi(today);
  for (const instance of [api, original]) {
    instance('/api/tests/6/submit', 'POST', { answer_ids: instance('/api/tests/6').demoAnswers });
    stories.forEach((s, i) => instance('/api/diary', 'POST', { date: ['2026-12-26', '2026-12-27', today][i], text: s.text }));
  }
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
