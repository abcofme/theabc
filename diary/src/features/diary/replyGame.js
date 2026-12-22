// Игра остаётся на устройстве. В хранилище попадают только числа, без текста дневника и ответа.
const keyFor = (owner, id) => `diary_reply_${owner}_${id}`;

// Повторный разбор с другого устройства может поменять и текст, и порядок карточек.
export function replyVersion(text) {
  let version = 0;
  for (let i = 0; i < (text?.length ?? 0); i++) version = (version * 31 + text.charCodeAt(i)) | 0;
  return version;
}

// Несколько уже разобранных случаев без дополнительных запросов и списаний.
export function earlierRounds(history, entry) {
  return history.filter(item => item.date < entry.date && item.event?.trim()
    && Number.isInteger(item.portrait_match_score) && item.portrait_match_score >= 0 && item.portrait_match_score <= 100)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 3);
}

export function readPlay(owner, id) {
  const empty = { guess: null, saved: [], version: null };
  if (!owner) return empty;
  try {
    const data = JSON.parse(localStorage.getItem(keyFor(owner, id)));
    const guess = data?.guess;
    return {
      version: Number.isInteger(data?.version) ? data.version : null,
      guess: Number.isInteger(guess) && guess >= 0 && guess <= 100 ? guess : null,
      saved: Array.isArray(data?.saved) ? data.saved.filter(n => Number.isSafeInteger(n) && n >= 0) : [],
    };
  } catch { return empty; }
}

export function storePlay(owner, id, play) {
  if (!owner) return false;
  try {
    const key = keyFor(owner, id);
    if (!play || (play.guess == null && !play.saved.length)) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ guess: play.guess, saved: play.saved, version: play.version }));
    return true;
  } catch { return false; }
}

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
