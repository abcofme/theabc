import { nextTestStep } from '../tests/testProgress.js';
import { diaryTopic } from '../tests/diaryTopics.js';
import { analysisTestProgress } from '../../context/profile.js';

// В хранилище маршрута нет ответов, текста записей или отчёта.
export function readGuide(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved?.entries) && saved.entries.length <= 3 &&
      saved.entries.every(e => Number.isInteger(e?.id) && Number.isInteger(e.passed))) {
      return saved;
    }
  } catch { /* Если хранилище недоступно, ведём по шагам в текущей вкладке. */ }
  return { entries: [] };
}

// Данные успешной отправки нужны только до получения свежего профиля.
export function withTestResult(profile, testId) {
  if (!testId) return profile;
  const categories = profile.categories.map(category => {
    if (!category.tests.some(t => t.id === testId)) return category;
    return {
      ...category, has_test_result: true,
      tests: category.tests.map(t => t.id === testId ? { ...t, passed: true } : t),
    };
  });
  return { ...profile, categories };
}

export function guideRoute(profile, progress) {
  const { entries, lastTestId, reportId } = progress;
  const count = entries.length;
  const last = entries.at(-1);
  const { covered, total } = analysisTestProgress(profile);
  const tests = profile.categories.flatMap(c => c.tests);
  const passed = tests.filter(t => t.passed);
  const result = last && last.passed === passed.length
    ? passed.at(-1 - count) ?? passed.at(-1)
    : passed.find(t => t.id === lastTestId) ?? passed.at(-1);
  const info = { covered, total, count, lastId: last?.id, passed: passed.length, result };
  if (last && progress.reviewId === last.id) return { ...info, step: 2 * count, kind: 'review' };
  if (reportId) return { ...info, step: 7, kind: 'done', reportId };
  if (count === 3 && covered === total && total > 0) {
    // Если на личном балансе не хватает листиков, ведём только к одному тесту с бонусом.
    const short = profile.access_level !== 'Premium' && profile.balance < profile.prices?.report;
    const bonus = short ? profile.bonuses?.find(b => !b.done && b.amount > 0 &&
      tests.some(t => t.id === b.test_id && !t.passed)) : null;
    return { ...info, step: 7, kind: 'report', bonus };
  }

  // При пяти категориях идём от одной к трём и затем ко всем пяти.
  const goal = [1, Math.ceil((total + 1) / 2), total][Math.min(count, 2)];
  const missing = Math.max(0, goal - covered);
  const candidates = profile.categories.filter(c => covered === total || !(c.has_test_result ?? c.tests.some(t => t.passed)))
    .flatMap(c => c.tests.filter(t => !t.passed));
  const extra = last ? 2 - Math.max(0, passed.length - last.passed) : lastTestId ? 0 : 1;
  // Учитываем готовые результаты, если в профиле больше нет новых тестов.
  const remaining = missing || Math.max(0, Math.min(extra, candidates.length));
  if (remaining || !total) {
    return {
      ...info, step: Math.min(5, 2 * count + 1), kind: 'tests',
      candidates, remaining,
    };
  }
  return { ...info, step: 2 * count + 2, kind: 'entry' };
}

export function guideTarget(route, ownerId, today, action) {
  switch (route.kind) {
    case 'tests': {
      const { test, progress } = nextTestStep(ownerId, route.candidates);
      return test ? { tab: 'tests', testId: test.id, resume: Boolean(progress) } : null;
    }
    case 'entry':
      return { tab: 'diary', question: route.result?.guidePrompt ?? diaryTopic(route.result?.id).question, date: today };
    case 'review':
      return { tab: 'diary' };
    case 'report':
      if (action === 'earn') {
        return route.bonus ? { tab: 'tests', testId: route.bonus.test_id, resume: true } : null;
      }
      return { tab: 'profile', section: 'reports', type: 'effective_reactions' };
    case 'done':
      return { tab: 'profile', section: 'reports', report: route.reportId };
    default:
      return null;
  }
}

export function addGuideEntry(progress, route, id, awaitingReply = false) {
  if (route.kind !== 'entry' || progress.entries.length !== route.count ||
      progress.entries.some(entry => entry.id === id)) return progress;
  const next = { ...progress, entries: [...progress.entries, { id, passed: route.passed }] };
  if (awaitingReply) next.reviewId = id;
  return next;
}

export function reviewGuideEntry(progress, id) {
  if (progress.reviewId !== id) return progress;
  const next = { ...progress };
  delete next.reviewId;
  return next;
}

export function removeGuideEntry(progress, id) {
  if (progress.reportId || !progress.entries.some(entry => entry.id === id)) return progress;
  return { ...reviewGuideEntry(progress, id), entries: progress.entries.filter(entry => entry.id !== id) };
}
