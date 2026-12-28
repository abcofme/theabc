const params = new URLSearchParams(globalThis.location?.search);
const guide = params.get('guide');
export const demoStep = guide === '1' ? (/^[1-7]$/.test(params.get('step')) ? Number(params.get('step')) : 1) : 0;
export const guided = Boolean(demoStep) || guide === 'personal';
export const demoUser = { id: 'guide-demo', first_name: 'Анна · демо', auth_provider: 'password', avatar_kind: 'logo' };

export const demoLink = step => step === 1 ? '?guide=1' : `?guide=1&step=${step}`;

// Один план задаёт начальный экран, примеры в дневнике и прогресс маскота.
export function demoPlan(step) {
  const tests = [6, 12, 8, 16, 5].slice(0, [0, 1, 1, 3, 3, 5, 5][step - 1]);
  const entries = [1, 3, 5].slice(0, Math.floor((step - 1) / 2)).map((passed, i) => ({ id: i + 1, passed }));
  return { tests, entries, lastTestId: tests.at(-1), reportId: step === 7 ? 1 : null };
}

// Черновики, ответы и позиции карточек в демо живут только до перезагрузки вкладки.
const values = new Map();
const temporary = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: key => values.delete(key),
};
export const appStorage = () => demoStep ? temporary : localStorage;
