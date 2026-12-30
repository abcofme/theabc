// Вкладка хранит только номер прогона. Сервер дополнительно проверяет
// исходную HttpOnly cookie. В URL и локальное хранилище номер не попадает.
export const runKey = 'azbuka-test:first-run:v1';

export function readFirstRun() {
  try { return sessionStorage.getItem(runKey); }
  catch { return null; }
}

export async function beginFirstRun(api) {
  const { run_id: id } = await api('/api/auth/first-run', { method:'POST' });
  if (!id || typeof id !== 'string') throw new Error('Не удалось открыть новый профиль.');
  try {
    sessionStorage.removeItem('swipe_tutorial_seen');
    sessionStorage.removeItem('azbuka-test:appearance:v1');
    sessionStorage.setItem(runKey, id);
    if (readFirstRun() !== id) throw new Error();
  } catch {
    throw new Error('Разреши хранение данных в этой вкладке и попробуй снова.');
  }
}

export function exitFirstRun() {
  sessionStorage.removeItem(runKey);
  location.replace('/test/');
}
