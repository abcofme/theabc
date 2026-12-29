// У вкладок одна cookie. Второй запуск сначала должен увидеть сессию,
// которую открыла первая вкладка. В старых WebView блокировок может не быть.
export function withStandLock(action, locks = navigator.locks) {
  return locks?.request ? locks.request('azbuka-test-session', action) : action();
}

export function startsJourney(search, hash = '') {
  const params = new URLSearchParams(search);
  if (params.get('demo') === 'journey') return true;
  return !hash && !['tab', 'section', 'page', 'report', 'demo', 'activity', 'invite'].some(key => params.has(key));
}

export function openStand(api, locks) {
  // Сервер сначала восстанавливает существующую сессию. Новому браузеру
  // сразу открывает пустой профиль, без предварительного запроса с ошибкой 401.
  return withStandLock(() => api('/api/auth/guest', { method: 'POST' }), locks);
}
