import { currentUser, isTestSite } from '../../utils/platform';

// Здесь хранятся шаги и утренние заметки для этого профиля. Черновики дневника живут отдельно.
const storageKey = () => (isTestSite ? 'azbuka-test' : 'azbuka') + ':journey:v1:' + currentUser()?.id;
const volatile = new Map();

export function readJourney() {
  const key = storageKey();
  if (volatile.has(key)) return volatile.get(key);
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Хранилище недоступно. */ }
  return {};
}

export function setJourney(fields) {
  const key = storageKey();
  const next = fields ? { ...readJourney(), ...fields } : {};
  let synced = true;
  try {
    if (fields) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
    volatile.delete(key);
  } catch {
    volatile.set(key, next);
    synced = false;
  }
  window.dispatchEvent(new Event('journey-updated'));
  return synced;
}

export function recordDay(day, update) {
  const log = readJourney().log ?? {};
  const data = { ...log, [day]: { ...log[day], ...update } };
  return setJourney({ log: Object.fromEntries(Object.keys(data).sort().slice(-90).map(d => [d, data[d]])) });
}

export function rememberMatch(topic, testId, goal) {
  setJourney({ topic, testId, goal });
}
