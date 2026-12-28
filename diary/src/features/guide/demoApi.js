import { parseISO, subDays, subMonths, subYears } from 'date-fns';
import { dayKey } from '../diary/utils.js';
import { diaryTopic } from '../tests/diaryTopics.js';
import { questionCatalog } from '../tests/questionCatalog.js';
import { isDemo } from './mode.js';
import { describeAnswers, diaryReflection, focusQuestion, reflectionReport, reflections } from './reflection.js';

const groups = [
  ['Темперамент', [6, 27]],
  ['Общительность', [12, 13, 10, 11, 2]],
  ['Самооценка', [8, 3, 9]],
  ['Профориентация', [16, 4, 17, 18, 19, 20, 21]],
  ['Личность', [5, 14, 15]],
];
const tests = new Map(questionCatalog.map(({ testId, testName, questions }) => [testId, {
  id: testId, name: testName,
  questions: questions.map(({ id, question }) => ({
    id, name: question, answers: [{ id: id * 2, name: 'Да' }, { id: id * 2 + 1, name: 'Нет' }],
  })),
}]));

const prices = {
  diary_answer: 16, report: 61, portrait: 96, compatibility: 88,
  premium: 299, min_topup_leaves: 34, max_topup_leaves: 50000, rubles_per_leaf: 3,
};

function reportPeriod({ period, start_date, end_date, today }) {
  const end = parseISO(today);
  const from = {
    week: subDays(end, 6), month: subMonths(end, 1),
    '3months': subMonths(end, 3), year: subYears(end, 1),
  }[period];
  return { start: period === 'custom' ? start_date : from ? dayKey(from) : null, end: end_date || today };
}

// Один экземпляр на документ. Обработчики не обращаются к сети, cookie и хранилищу аккаунта.
export function createDemoApi(today = dayKey(new Date())) {
  const results = new Map();
  const completed = new Set();
  const entries = new Map();
  const reports = new Map();
  let nextEntry = 1;
  let nextReport = 1;
  let balance = 300;
  let portrait = null;

  function bonus(test) {
    const first = !completed.size;
    const carried = [...completed].slice(1).reduce((sum, id) => sum + tests.get(id).questions.length, 0) % 3;
    return {
      amount: completed.has(test.id) ? 0 : first ? 17 : Math.floor((carried + test.questions.length) / 3),
      first_test: first, answers_per_leaf: 3, carried_answers: first ? 0 : carried, question_count: test.questions.length,
    };
  }
  function submit(test, answers, quick) {
    if (results.has(test.id)) return { saved: false, result: results.get(test.id).result, bonus_amount: 0 };
    const focus = focusQuestion(test);
    const questions = quick && focus ? [focus] : test.questions;
    if (answers?.length !== questions.length || !questions.every((q, i) => q.answers.some(a => a.id === answers[i]))) {
      throw Object.assign(new Error('Нужен ответ на каждый вопрос.'), { status: 422 });
    }
    const { first_test, amount } = quick ? { first_test: false, amount: 0 } : bonus(test);
    const response = describeAnswers(test, questions, answers);
    results.set(test.id, response);
    completed.add(test.id);
    balance += amount;
    return { result: response.result, saved: true, bonus_amount: amount, first_test };
  }
  function profile() {
    const categories = groups.map(([name, ids], i) => ({
      name, id: i + 1, has_test_result: ids.some(id => results.has(id)),
      tests: ids.map(id => ({ id, name: tests.get(id).name, passed: results.has(id), result_text: results.get(id)?.result, guidePrompt: results.get(id)?.prompt })),
    }));
    return {
      categories, total_tests: tests.size, passed_tests: results.size, prices, balance,
      portrait, access_level: 'Free', payments_enabled: false, has_active_subscription: false,
      bonuses: [...tests.values()].map(test => ({
        kind: `test:${test.id}`, title: test.name, test_id: test.id, done: completed.has(test.id), ...bonus(test),
      })),
    };
  }
  function saveEntry(date, text, id = nextEntry++, addition = null) {
    const canAnswer = results.size > 0 && balance >= prices.diary_answer;
    if (canAnswer) balance -= prices.diary_answer;
    const reply = canAnswer ? diaryReflection([...results.values()]) : { portrait_match_score: null, portrait_match_explanation: null };
    const entry = { id, event: text, date, reaction: '', rating: null, addition, ...reply };
    entries.set(id, entry);
    return { id, addition, analysis_started: false, trainingEntry: entry };
  }
  function inPeriod(params) {
    const { start, end } = reportPeriod({ today, ...params });
    return [...entries.values()].filter(e => (!start || e.date >= start) && e.date <= end)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  }
  function generate(params) {
    const selected = inPeriod(params);
    if (!selected.length) throw new Error('В этом периоде пока нет записей.');
    const { start, end } = reportPeriod({ today, ...params });
    const report = {
      id: nextReport++, created_at: new Date().toISOString(), is_read: false,
      period_start: start, period_end: end, ...reflectionReport(params.report_type, selected),
    };
    reports.set(report.id, report);
    balance -= prices.report;
    return report;
  }

  return (path, method = 'GET', body = {}) => {
    const [url, query] = path.split('?');
    const params = Object.fromEntries(new URLSearchParams(query));
    if (url === '/api/profile') return profile();
    const testRoute = /^\/api\/tests\/(\d+)(?:\/(submit|progress))?$/.exec(url);
    if (testRoute) {
      const test = tests.get(Number(testRoute[1]));
      if (test && method === 'GET') return {
        ...test, bonus: bonus(test), passed: results.has(test.id), guideQuestion: focusQuestion(test),
        description: `Поговорим ${diaryTopic(test.id).topic}.`,
      };
      if (test && method === 'POST' && testRoute[2] === 'submit') return submit(test, body.answer_ids, body.quick);
      if (test && method === 'DELETE' && testRoute[2] === 'progress') return results.delete(test.id);
    }
    if (url === '/api/diary/overview') {
      const end = params.today ?? today;
      const days = new Set([...entries.values()].map(e => e.date));
      let streak = 0;
      const offset = days.has(end) ? 0 : 1;
      while (days.has(dayKey(subDays(parseISO(end), streak + offset)))) streak++;
      return { entries: inPeriod({ today: end, period: 'week' }), streak, best_streak: streak, streak_today: !offset };
    }
    if (url === '/api/diary') {
      if (method === 'POST') return saveEntry(body.date, body.text);
      return [...entries.values()].filter(e => e.date.startsWith(`${params.year}-${params.month.padStart(2, '0')}`));
    }
    const reflection = /^\/api\/diary\/(\d+)\/reflection$/.exec(url);
    if (reflection && method === 'POST') {
      const entry = entries.get(Number(reflection[1]));
      if (!entry?.observations || !reflections.includes(body.choice)) throw new Error('Не удалось сохранить отметку.');
      entries.set(entry.id, { ...entry, reflection: body.choice });
      return { choice: body.choice };
    }
    const diaryRoute = /^\/api\/(diary|analyze-reaction)\/(\d+)(\/addition)?$/.exec(url);
    if (diaryRoute) {
      const entry = entries.get(Number(diaryRoute[2]));
      if (!entry) throw Object.assign(new Error('Запись удалена.'), { status: 404 });
      if (method === 'DELETE') return entries.delete(entry.id);
      if (method === 'PATCH') return saveEntry(entry.date, body.text, entry.id, entry.addition);
      if (diaryRoute[3]) return saveEntry(entry.date, entry.event, entry.id, [entry.addition, body.text].filter(Boolean).join('\n\n'));
      if (diaryRoute[1] === 'analyze-reaction') {
        saveEntry(entry.date, entry.event, entry.id, entry.addition);
        const updated = entries.get(entry.id);
        return { trainingEntry: updated };
      }
      return entry;
    }
    if (url === '/api/reports') return [...reports.values()].reverse();
    if (url === '/api/reports/entries-count') return { count: inPeriod(params).length };
    if (url === '/api/reports/generate') return generate(body);
    const reportRoute = /^\/api\/reports\/(\d+)(\/read)?$/.exec(url);
    if (reportRoute) {
      const id = Number(reportRoute[1]);
      if (method === 'DELETE') return reports.delete(id);
      if (reportRoute[2] && reports.has(id)) reports.set(id, { ...reports.get(id), is_read: true });
      return {};
    }
    if (url === '/api/portrait/generate') {
      portrait = { tests_count: results.size, updated_at: new Date().toISOString(),
        content: [...results.values()].map(item => `## ${item.title}\n\n${item.statement}`).join('\n\n') };
      balance -= prices.portrait;
      return {};
    }
    if (url === '/api/portrait/clear') { portrait = null; return {}; }
    if (url === '/api/friends') return {
      current_user_has_portrait: !!portrait, incoming_requests: [], outgoing_requests: [], friends: [],
    };
    throw new Error('Это действие доступно в личном профиле.');
  };
}

export const demoApi = isDemo ? createDemoApi() : null;
