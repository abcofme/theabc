// Если закрыли мини-приложение до ответа, возобновляем только GET, в пределах исходного таймаута.
const waitingKey = owner => 'diary_waiting_' + owner;
export const POLL_TIMEOUT = 150000;
export function readWaiting(owner, now = Date.now()) {
  if (!owner) return {};
  try {
    const pending = JSON.parse(localStorage.getItem(waitingKey(owner)));
    return Object.fromEntries(Object.entries(pending || {}).filter(([id, start]) =>
      /^[1-9]\d*$/.test(id) && Number.isSafeInteger(start) && start <= now && now - start < POLL_TIMEOUT));
  } catch { return {}; }
}

export function trackWaiting(owner, id, start) {
  if (!owner) return;
  try {
    const pending = readWaiting(owner);
    if (start) pending[id] = start;
    else delete pending[id];
    if (Object.keys(pending).length) localStorage.setItem(waitingKey(owner), JSON.stringify(pending));
    else localStorage.removeItem(waitingKey(owner));
  } catch { /* Опрос продолжится в открытой вкладке. */ }
}
