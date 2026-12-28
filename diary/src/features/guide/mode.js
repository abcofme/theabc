const params = new URLSearchParams(globalThis.location?.search);
const guide = params.get('guide');
export const isDemo = guide === '1';
export const guided = isDemo || guide === 'personal';
export const demoUser = { id: 'guide-demo', first_name: 'Мой профиль', auth_provider: 'password', avatar_kind: 'logo' };

// Черновики, ответы и позиции карточек в демо живут только до перезагрузки вкладки.
const values = new Map();
const temporary = {
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: key => values.delete(key),
};
export const appStorage = () => isDemo ? temporary : localStorage;
