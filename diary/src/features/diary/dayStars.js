// У гостей отрицательные ID. Без профиля никаких общих отметок не создаём.
function storageKey(owner, day, kind = 'stars') {
  if (!Number.isSafeInteger(owner) || !owner || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return null;
  return `${import.meta.env?.BASE_URL === '/test/' ? 'azbuka-test' : 'azbuka'}:day-${kind}:v1:${owner}:${day}`;
}

const isEntry = id => Number.isSafeInteger(id) && id > 0;

export function readFavorite(owner, day, ids) {
  const key = storageKey(owner, day);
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
  const key = storageKey(owner, day);
  if (!key || (id !== null && !isEntry(id))) return false;
  try {
    if (id === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify({ favorite: id }));
    return true;
  } catch {
    return false;
  }
}

// Группы на карте — личная сортировка. В хранилище только номера записей и ключи групп.
export const dayGroups = new Map([
  ['keep', 'Запомнить'], ['later', 'На завтра'], ['release', 'Отпустить'], ['think', 'Обдумать'],
]);

export function readGroups(owner, day, rows) {
  const key = storageKey(owner, day, 'groups');
  if (!key) return new Map();
  try {
    const saved = new Map(JSON.parse(localStorage.getItem(key)));
    const valid = new Map();
    for (const { id } of rows) {
      if (isEntry(id) && dayGroups.has(saved.get(id))) valid.set(id, dayGroups.get(saved.get(id)));
    }
    return valid;
  } catch { return new Map(); }
}

export function saveGroups(owner, day, groups) {
  const key = storageKey(owner, day, 'groups');
  if (!key) return false;
  const keys = new Map([...dayGroups].map(([key, title]) => [title, key]));
  const pairs = [];
  for (const [id, title] of groups) {
    if (!isEntry(id) || !keys.has(title)) return false;
    pairs.push([id, keys.get(title)]);
  }
  try {
    if (!pairs.length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(pairs));
    return true;
  } catch { return false; }
}
