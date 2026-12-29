// У гостей отрицательные ID. Без профиля никаких общих отметок не создаём.
function starsKey(owner, day) {
  if (!Number.isSafeInteger(owner) || !owner || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  return `azbuka-test:day-stars:v1:${owner}:${day}`;
}

const isEntry = id => Number.isSafeInteger(id) && id > 0;

// Фильтрация по текущему дню убирает звёзды удалённых записей и их отметки.
export function cleanStars(state, ids) {
  const current = new Set(ids);
  const previous = Array.isArray(state?.seen) ? state.seen : [];
  const seen = [...new Set(previous.filter(id => isEntry(id) && current.has(id)))];
  return { seen, favorite: seen.includes(state?.favorite) ? state.favorite : null };
}

export function changeStar(state, id, action) {
  if (!isEntry(id) || (action !== 'see' && action !== 'favorite')) return state;
  const seen = state.seen.includes(id) ? state.seen : [...state.seen, id];
  const favorite = action === 'favorite' ? (state.favorite === id ? null : id) : state.favorite;
  return { seen, favorite };
}

export function readStars(owner, day, ids) {
  const key = starsKey(owner, day);
  try {
    if (key) return cleanStars(JSON.parse(localStorage.getItem(key)), ids);
  } catch { /* Нет доступа к хранилищу или повреждён JSON. */ }
  return { seen: [], favorite: null };
}

export function saveStars(owner, day, state) {
  const key = starsKey(owner, day);
  if (!key || !Array.isArray(state?.seen)) return false;
  // Храним только номера записей. Слова и выбранные приоритеты остаются в дневнике.
  const stars = cleanStars(state, state.seen);
  try {
    if (stars.seen.length) localStorage.setItem(key, JSON.stringify(stars));
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
