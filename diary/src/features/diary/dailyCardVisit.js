// Храним только последнюю местную дату показа, отдельно для каждого профиля.
const seen = new Map();
const prefix = import.meta.env?.BASE_URL === '/test/' ? 'azbuka-test' : 'azbuka';
const key = owner => prefix + ':day-card:' + owner;

export function dailyCardDue(owner, today) {
  if (owner == null || seen.get(owner) === today) return false;
  try {
    return localStorage.getItem(key(owner)) !== today;
  } catch {
    return true;
  }
}

export function markDailyCardShown(owner, today) {
  if (owner == null) return;
  seen.set(owner, today);
  try {
    localStorage.setItem(key(owner), today);
  } catch { /* При запрете хранилища помним показ до перезагрузки. */ }
}
