import { appStorage } from '../guide/mode.js';
// В очереди только ID записей в порядке первого разбора у этого пользователя.
// Убираем целые круги, чтобы оставшиеся записи сохранили свои сцены.
const scenes = ['sail', 'mill', 'balloon', 'cabin', 'orbit'];
const historyLimit = scenes.length * 20;
const sceneKey = owner => 'diary_scenes_' + owner;
const inMemory = new Map();

export function readSceneOrder(owner) {
  if (!owner) return [];
  if (inMemory.has(owner)) return inMemory.get(owner).slice();
  try {
    const ids = JSON.parse(appStorage().getItem(sceneKey(owner)) || '[]');
    if (Array.isArray(ids) && ids.length <= historyLimit &&
        ids.every(id => Number.isSafeInteger(id) && id > 0)) return ids;
  } catch { /* Хранилище недоступно или повреждено. */ }
  return [];
}

export function rememberScene(owner, id) {
  const ids = readSceneOrder(owner);
  if (!owner || !Number.isSafeInteger(id) || id <= 0 || ids.includes(id)) return ids;
  if (ids.length === historyLimit) ids.splice(0, scenes.length);
  ids.push(id);
  try {
    appStorage().setItem(sceneKey(owner), JSON.stringify(ids));
    inMemory.delete(owner);
  } catch { inMemory.set(owner, ids); }
  return ids;
}

export function sceneFor(ids, id) {
  return scenes[ids.indexOf(id) % scenes.length] ?? scenes[0];
}

// Если закрыли мини-приложение до ответа, возобновляем только GET, в пределах исходного таймаута.
const waitingKey = owner => 'diary_waiting_' + owner;
export const POLL_TIMEOUT = 150000;
export function readWaiting(owner, now = Date.now()) {
  if (!owner) return {};
  try {
    const pending = JSON.parse(appStorage().getItem(waitingKey(owner)));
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
    if (Object.keys(pending).length) appStorage().setItem(waitingKey(owner), JSON.stringify(pending));
    else appStorage().removeItem(waitingKey(owner));
  } catch { /* Опрос продолжится в открытой вкладке. */ }
}
