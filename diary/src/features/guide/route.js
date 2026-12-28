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
  if (reportId) return { ...info, step: 7, kind: 'done', reportId };
  if (count === 3 && covered === total && total > 0) return { ...info, step: 7, kind: 'report' };

  // При пяти категориях идём от одной к трём и затем ко всем пяти.
  // Если часть пройдена заранее, дополнительные тесты можно пропустить.
  const goal = [1, Math.ceil((total + 1) / 2), total][Math.min(count, 2)];
  const missing = Math.max(0, goal - covered);
  const candidates = profile.categories.filter(c => covered === total || !(c.has_test_result ?? c.tests.some(t => t.passed)))
    .flatMap(c => c.tests.filter(t => !t.passed));
  const extra = last ? 2 - Math.max(0, passed.length - last.passed) : lastTestId ? 0 : 1;
  const optional = missing ? 0 : Math.max(0, Math.min(extra, candidates.length));
  if (missing || optional || !total) {
    return {
      ...info, step: Math.min(5, 2 * count + 1), kind: 'tests',
      candidates, remaining: missing || optional, canSkip: optional > 0,
    };
  }
  return { ...info, step: 2 * count + 2, kind: 'entry' };
}

export function addGuideEntry(progress, route, id) {
  if ((route.kind !== 'entry' && !route.canSkip) || progress.entries.length !== route.count ||
      progress.entries.some(entry => entry.id === id)) return progress;
  return { ...progress, entries: [...progress.entries, { id, passed: route.passed }] };
}

export function removeGuideEntry(progress, id) {
  if (progress.reportId || !progress.entries.some(entry => entry.id === id)) return progress;
  return { ...progress, entries: progress.entries.filter(entry => entry.id !== id) };
}
