// У гостей отрицательные ID. Без профиля никаких общих отметок не создаём.
function favoriteKey(owner, day) {
  if (!Number.isSafeInteger(owner) || !owner || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  return `${import.meta.env?.BASE_URL === '/test/' ? 'azbuka-test' : 'azbuka'}:day-stars:v1:${owner}:${day}`;
}

const isEntry = id => Number.isSafeInteger(id) && id > 0;

export function readFavorite(owner, day, ids) {
  const key = favoriteKey(owner, day);
  if (!key) return null;
  try {
    // Ключ и поле прежние. Историю просмотров убираем только при новом выборе.
    const saved = JSON.parse(localStorage.getItem(key));
    const id = saved?.favorite;
    if (!isEntry(id) || !ids.includes(id)) return null;
    if ('seen' in saved && !(Array.isArray(saved.seen) && saved.seen.includes(id))) return null;
    return id;
  } catch {
    return null;
  }
}

export function saveFavorite(owner, day, id) {
  const key = favoriteKey(owner, day);
  if (!key || (id !== null && !isEntry(id))) return false;
  try {
    if (id === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ favorite: id }));
    return true;
  } catch {
    return false;
  }
}
