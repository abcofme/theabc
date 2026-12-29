// У вкладок одна cookie. Второй запуск сначала должен увидеть сессию,
// которую открыла первая вкладка. В старых WebView блокировок может не быть.
export function withStandLock(action, locks = navigator.locks) {
  return locks?.request ? locks.request('azbuka-test-session', action) : action();
}

export async function openStand(api, search, locks) {
  if (new URLSearchParams(search).get('login') === '1') return null;
  return withStandLock(async () => {
    try {
      return await api('/api/auth/session');
    } catch (error) {
      if (error.status !== 401) throw error;
    }
    return api('/api/auth/guest', { method: 'POST' });
  }, locks);
}

// Сохраняем приглашение, вкладку и ссылку на конкретную игру.
export function standUrl(href) {
  const url = new URL(href);
  url.searchParams.delete('login');
  return url.href;
}
