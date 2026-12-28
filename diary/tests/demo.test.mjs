import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApi } from '../src/features/guide/demoApi.js';
import { readDeepLink } from '../src/navigation/routes.js';
import { guideRoute, guideTarget, addGuideEntry, reviewGuideEntry } from '../src/features/guide/route.js';
import { reflections } from '../src/features/guide/reflection.js';
import { formatResultText } from '../src/components/resultFormatting.js';
import { analysisState } from '../src/features/diary/utils.js';

const today = '2026-12-28';
const events = ['После тренировки вернулся на работу.', 'Выступил на встрече.', 'Поменял план проекта.'];

function answerOne(api, testId, yes) {
  const path = `/api/tests/${testId}`;
  const { guideQuestion } = api(path);
  return api(`${path}/submit`, 'POST', { quick: true, answer_ids: [guideQuestion.answers[yes ? 0 : 1].id] });
}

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

test('Все тесты открываются целиком и принимают только введённые ответы, пересдача без второго бонуса', () => {
  const api = createDemoApi(today);
  const items = api('/api/profile').categories.flatMap(c => c.tests);
  assert.equal(items.length, 20);
  for (const { id } of items) {
    const url = `/api/tests/${id}`;
    const { questions } = api(url);
    assert.equal(questions.length, 20);
    const answer_ids = questions.map((q, i) => q.answers[i % 2].id);
    assert.throws(() => api(`${url}/submit`, 'POST', { answer_ids: [] }), /каждый вопрос/);
    const submit = () => api(`${url}/submit`, 'POST', { answer_ids });
    const data = submit();
    assert.match(data.result, /«Да» — 10, «Нет» — 10/);
    assert.doesNotMatch(data.result, /undefined/);
    assert.equal(submit().saved, false);
    api(`${url}/progress`, 'DELETE');
    assert.equal(submit().bonus_amount, 0);
  }
  assert.equal(api('/api/profile').passed_tests, 20);
});

test('Разные ответы меняют итог, вопрос дневника и «Зеркало», никакие ответы не подставляются', () => {
  const outcomes = [true, false].map(yes => {
    const api = createDemoApi(today);
    const test = api('/api/tests/6');
    assert.equal(test.demoAnswers, undefined);
    assert.equal(api('/api/profile').demoEntries, undefined);
    const bad = { quick: true, answer_ids: [test.questions[0].answers[0].id] };
    assert.throws(() => api('/api/tests/6/submit', 'POST', bad), /каждый вопрос/);
    const { result } = answerOne(api, 6, yes);
    const route = guideRoute(api('/api/profile'), { entries: [], lastTestId: 6 });
    const { question } = guideTarget(route, null, today);
    const { trainingEntry } = api('/api/diary', 'POST', { date: today, text: events[0] });
    assert.equal(trainingEntry.portrait_match_score, null);
    assert.equal(analysisState(trainingEntry, false, null), 'done');
    assert.throws(() => api('/api/diary/1/reflection', 'POST', { choice: 'unrecognised' }));
    return { question, result, mirror: trainingEntry.portrait_match_explanation };
  });
  for (const key of ['result', 'question', 'mirror']) assert.notEqual(outcomes[0][key], outcomes[1][key]);
});

test('Отчёт учитывает пять ответов пользователя, три записи и отметки в «Зеркале»', () => {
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
      assert.equal(answerOne(api, id, !i).saved, true);
      progress = { ...progress, lastTestId: id };
    }
    assert.equal(route().kind, 'entry');
    assert.equal(target().tab, 'diary');
    assert.ok(target().question);
    const { id, trainingEntry } = api('/api/diary', 'POST', { date: today, text: events[n] });
    const entry = api(`/api/diary/${id}`);
    assert.match(entry.portrait_match_explanation, /## Зеркало/);
    assert.equal(trainingEntry.observations.length, group);
    assert.equal(entry.event, events[n]);
    progress = addGuideEntry(progress, route(), id, !!trainingEntry.observations);
    assert.equal(route().kind, 'review');
    assert.equal(route().step, n * 2 + 2);
    assert.deepEqual(target(), { tab: 'diary' });
    assert.equal(reviewGuideEntry(progress, id - 1), progress);
    assert.equal(addGuideEntry(progress, route(), id + 1), progress);
    api(`/api/diary/${id}/reflection`, 'POST', { choice: reflections[n] });
    progress = reviewGuideEntry(progress, id);
  }
  assert.equal(route().kind, 'report');
  assert.equal(profile().passed_tests, 5);
  assert.equal(api('/api/reports/entries-count?period=all').count, 3);
  const report = api('/api/reports/generate', 'POST', { report_type: 'effective_reactions', period: 'all', today });
  assert.deepEqual(target(), { tab: 'profile', section: 'reports', type: 'effective_reactions' });
  progress.reportId = report.id;
  assert.deepEqual(target(), { tab: 'profile', section: 'reports', report: report.id });
  for (const item of [...events, ...reflections]) assert.ok(report.content.includes(item));
  const tests = profile().categories.flatMap(c => c.tests.filter(t => t.passed));
  for (const t of tests) assert.ok(report.content.includes(t.result_text.split('\n\n')[1].replace(/^«(Да|Нет)»\. /, '')));
  const sections = formatResultText(report.content).split(/^## /m).filter(Boolean);
  for (const [i, event] of events.entries()) {
    const section = sections.find(s => s.includes(event));
    assert.ok(section.includes(reflections[i]));
    assert.ok(!section.includes(events[(i + 1) % events.length]));
  }
  assert.doesNotMatch(report.content, /Анн[аеыу]|[Пп]ример/);
});

test('Период, исправления, удаления и остаток листиков изолированы в пределах экземпляра демо', () => {
  const api = createDemoApi(today);
  const original = createDemoApi(today);
  for (const instance of [api, original]) {
    answerOne(instance, 6, false);
    events.forEach((s, i) => instance('/api/diary', 'POST', { date: ['2026-12-26', '2026-12-27', today][i], text: s }));
  }
  const params = { report_type: 'energy', period: 'custom', start_date: today, today };
  assert.equal(api(`/api/reports/entries-count?period=custom&start_date=${today}`).count, 1);
  const report = api('/api/reports/generate', 'POST', params);
  assert.ok(report.content.includes(events[2]));
  assert.ok(!report.content.includes(events[0]));
  api('/api/diary/1', 'PATCH', { text: 'Изменённая запись' });
  assert.equal(api('/api/diary/1').event, 'Изменённая запись');
  api('/api/diary/2', 'DELETE');
  assert.equal(api('/api/diary/overview').entries.length, 2);
  assert.equal(original('/api/diary/overview').entries.length, 3);
  assert.notEqual(original('/api/profile').balance, api('/api/profile').balance);
  assert.equal(original('/api/profile').payments_enabled, false);
  assert.throws(() => api('/api/auth/session'));
  assert.throws(() => api('/api/subscription/buy', 'POST'));
});
