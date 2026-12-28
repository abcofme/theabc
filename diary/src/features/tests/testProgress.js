import { appStorage } from '../guide/mode.js';
const progressKey = (ownerId, testId) => `test_progress_${ownerId}_${testId}`;

export function discardLegacyTestProgress() {
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (/^test_progress_\d+$/.test(key)) localStorage.removeItem(key);
    }
  } catch { /* Хранилище может быть недоступно. */ }
}

export function readTestProgress(ownerId, testId) {
  const empty = { answers: [], index: 0, total: null };
  if (ownerId == null) return empty;
  try {
    const saved = JSON.parse(appStorage().getItem(progressKey(ownerId, testId)));
    return { answers: Array.isArray(saved?.answers) ? saved.answers : [], index: Number.isInteger(saved?.index) && saved.index >= 0 ? saved.index : 0, total: Number.isInteger(saved?.total) ? saved.total : null };
  } catch { return empty; }
}

export function saveTestProgress(ownerId, testId, value) {
  if (ownerId == null) return;
  try { appStorage().setItem(progressKey(ownerId, testId), JSON.stringify(value)); } catch { /* Продолжение доступно в текущей сессии. */ }
  window.dispatchEvent(new Event('test-progress:changed'));
}

export function clearTestProgress(ownerId, testId) {
  if (ownerId == null) return;
  try { appStorage().removeItem(progressKey(ownerId, testId)); } catch { /* Хранилище может быть недоступно. */ }
  window.dispatchEvent(new Event('test-progress:changed'));
}

export function resumeTestProgress(saved, total, questions) {
  if (questions && (saved.total !== total || saved.answers.some((id, i) =>
    !questions[i]?.answers?.some(answer => answer.id === id)))) {
    return { index: 0, answers: [], pending: false };
  }
  const pending = total > 0 && saved.total === total && saved.answers.length === total && saved.index === total - 1;
  const index = Math.min(saved.index, Math.max(total - 1, 0), saved.answers.length);
  return { index, answers: saved.answers.slice(0, pending ? total : index), pending };
}

// В каталоге доступны сохранённые ответы. Сами вопросы проверит TestRunner при открытии.
export function nextTestStep(ownerId, tests) {
  const remaining = tests.filter(test => !test.passed);
  for (const test of remaining) {
    const saved = readTestProgress(ownerId, test.id);
    if (!saved.answers.length || !(saved.total > 0)) continue;
    const { index, pending } = resumeTestProgress(saved, saved.total);
    if (pending || index > 0) {
      return { test, progress: { question: index + 1, total: saved.total, pending } };
    }
  }
  return { test: remaining[0], progress: null };
}

export function swipeOptions(question) {
  if (question?.answers?.length !== 2) return null;
  const labels = question.answers.map(a => a.name.trim().toLowerCase());
  for (const [yes, no] of [['да', 'нет'], ['верно', 'неверно']]) {
    if (labels.includes(yes) && labels.includes(no)) {
      return { right: question.answers[labels.indexOf(yes)], left: question.answers[labels.indexOf(no)] };
    }
  }
  return null;
}
