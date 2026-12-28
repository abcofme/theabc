import { parseISO, subDays, subMonths, subYears } from 'date-fns';
import { dayKey } from '../diary/utils.js';
import { diaryTopic } from '../tests/diaryTopics.js';
import { questionCatalog } from '../tests/questionCatalog.js';
import { demoPlan, demoStep } from './mode.js';
import { sampleReply, sampleReport, sampleResults, stories } from './demoStories.js';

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

// Наборы отмеченных «Да» в истории Анны. Это примеры заполнения, без ключей тестов.
const exampleYes = {
  6: [4, 6, 7, 8, 16, 18],
  12: [1, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 20],
  8: [1, 2, 3, 4, 6, 7, 9, 13, 17, 18, 20],
  16: [4, 6, 8, 12, 14, 16, 17, 18, 20],
  5: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 15],
};
function answersFor(test) {
  const yes = exampleYes[test.id] ?? [1, 2, 5, 6, 8, 10, 11, 14, 16, 17, 19];
  return test.questions.map((q, i) => q.answers[yes.includes(i + 1) ? 0 : 1].id);
}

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
export function createDemoApi(step, today = dayKey(new Date())) {
  const plan = demoPlan(step);
  const results = new Map();
  const completed = new Set();
  const entries = new Map();
  const reports = new Map();
  let nextEntry = 1;
  let nextReport = 1;
  let balance = 300;
  let portrait = null;
  let friend = { id: 1, first_name: 'Лена', has_portrait: true, has_compatibility: false };
  const compatibility = '## Как вам договариваться\n\nАнна любит заранее согласовать срок, а Лене проще уточнять детали по ходу дела. В начале совместной работы договоритесь о времени короткой сверки.';

  function bonus(test) {
    const first = !completed.size;
    const carried = [...completed].slice(1).reduce((sum, id) => sum + tests.get(id).questions.length, 0) % 3;
    return {
      amount: completed.has(test.id) ? 0 : first ? 17 : Math.floor((carried + test.questions.length) / 3),
      first_test: first, answers_per_leaf: 3, carried_answers: first ? 0 : carried, question_count: test.questions.length,
    };
  }
  function submit(test, answers) {
    if (results.has(test.id)) return { saved: false, result: results.get(test.id), bonus_amount: 0 };
    if (answers?.length !== test.questions.length || !test.questions.every((q, i) => q.answers.some(a => a.id === answers[i]))) {
      throw Object.assign(new Error('Нужен ответ на каждый вопрос.'), { status: 422 });
    }
    const { first_test, amount } = bonus(test);
    const example = answersFor(test).every((id, i) => answers[i] === id);
    const yes = test.questions.filter((q, i) => answers[i] === q.answers[0].id).length;
    const result = example
      ? `## Результат Анны\n\n${sampleResults[test.id]}`
      : `## Ответы в демо\n\n«Да» — ${yes}, «Нет» — ${answers.length - yes}. В личном профиле ты получишь свой результат.\n\n## Пример Анны\n\n${sampleResults[test.id]}`;
    results.set(test.id, result);
    completed.add(test.id);
    balance += amount;
    return { result, saved: true, bonus_amount: amount, first_test };
  }
  function profile() {
    const categories = groups.map(([name, ids], i) => ({
      name, id: i + 1, has_test_result: ids.some(id => results.has(id)),
      tests: ids.map(id => ({ id, name: tests.get(id).name, passed: results.has(id), result_text: results.get(id) })),
    }));
    return {
      categories, total_tests: tests.size, passed_tests: results.size, prices, balance,
      portrait, access_level: 'Free', payments_enabled: false, has_active_subscription: false,
      demoEntries: stories.map(s => s.text),
      bonuses: [...tests.values()].map(test => ({
        kind: `test:${test.id}`, title: test.name, test_id: test.id, done: completed.has(test.id), ...bonus(test),
      })),
    };
  }
  function saveEntry(date, text, id = nextEntry++, addition = null) {
    const canAnswer = results.size > 0 && balance >= prices.diary_answer;
    if (canAnswer) balance -= prices.diary_answer;
    const reply = canAnswer ? sampleReply(text) : { portrait_match_score: null, portrait_match_explanation: null };
    entries.set(id, { id, event: text, date, reaction: '', rating: null, addition, ...reply });
    return { id, addition, analysis_started: canAnswer };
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
      period_start: start, period_end: end, ...sampleReport(params.report_type, selected),
    };
    reports.set(report.id, report);
    balance -= prices.report;
    return report;
  }

  for (const id of plan.tests) {
    const test = tests.get(id);
    submit(test, answersFor(test));
  }
  for (const { id } of plan.entries) {
    const date = dayKey(subDays(parseISO(today), plan.entries.length - id));
    saveEntry(date, stories[id - 1].text);
  }
  if (plan.reportId) generate({ report_type: 'effective_reactions', period: 'all' });

  return (path, method = 'GET', body = {}) => {
    const [url, query] = path.split('?');
    const params = Object.fromEntries(new URLSearchParams(query));
    if (url === '/api/profile') return profile();
    const testRoute = /^\/api\/tests\/(\d+)(?:\/(submit|progress))?$/.exec(url);
    if (testRoute) {
      const test = tests.get(Number(testRoute[1]));
      if (test && method === 'GET') return {
        ...test, bonus: bonus(test), passed: results.has(test.id), demoAnswers: answersFor(test),
        description: `Поговорим ${diaryTopic(test.id).topic}.`,
      };
      if (test && method === 'POST' && testRoute[2] === 'submit') return submit(test, body.answer_ids);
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
        return { score: updated.portrait_match_score, explanation: updated.portrait_match_explanation };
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
        content: '## Портрет Анны\n\nТы часто берёшь инициативу в команде. Лучше всего тебе работается, когда есть время сосредоточиться на одной задаче.\n\n## На что опереться\n\nПеред новой задачей попробуй договориться о сроке и распределить роли.' };
      balance -= prices.portrait;
      return {};
    }
    if (url === '/api/portrait/clear') { portrait = null; return {}; }
    if (url === '/api/friends') return {
      current_user_has_portrait: !!portrait, incoming_requests: [], outgoing_requests: [], friends: friend ? [friend] : [],
    };
    if (url === '/api/friends/1' && method === 'DELETE') { friend = null; return {}; }
    if (url === '/api/friends/compatibility' && friend) {
      friend = { ...friend, has_compatibility: true };
      balance -= prices.compatibility;
      return { content: compatibility };
    }
    if (url === '/api/friends/compatibility/1') return { content: compatibility };
    throw new Error('Это действие доступно в личном профиле.');
  };
}

export const demoApi = demoStep ? createDemoApi(demoStep) : null;
