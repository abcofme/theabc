// У вкладок одна cookie. Второй запуск сначала должен увидеть сессию,
// которую открыла первая вкладка. В старых WebView блокировок может не быть.
export function withStandLock(action, locks = navigator.locks) {
  return locks?.request ? locks.request('azbuka-test-session', action) : action();
}

export function startsJourney(search, hash = '', startParam) {
  if (startParam) return false;
  const params = new URLSearchParams(search);
  if (params.get('demo') === 'journey') return true;
  // Telegram добавляет служебный фрагмент при каждом запуске мини-приложения.
  return (!hash || hash.startsWith('#tgWebApp')) && !['tab', 'section', 'page', 'report', 'demo', 'activity', 'invite'].some(key => params.has(key));
}

export function openStand(api, locks) {
  // Сервер сначала восстанавливает существующую сессию. Новому браузеру
  // сразу открывает пустой профиль, без предварительного запроса с ошибкой 401.
  return withStandLock(() => api('/api/auth/guest', { method: 'POST' }), locks);
}
