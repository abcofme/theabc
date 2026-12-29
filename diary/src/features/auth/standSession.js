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

export async function openStand(api, locks) {
  return withStandLock(async () => {
    try {
      return await api('/api/auth/session');
    } catch (error) {
      if (error.status !== 401) throw error;
    }
    return api('/api/auth/guest', { method: 'POST' });
  }, locks);
}
