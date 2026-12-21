// Ссылки из уже отправленных сообщений бота должны открываться и после объединения вкладок.
export function readDeepLink(search, startParam) {
  const params = new URLSearchParams(search);
  const requested = params.get('tab');
  const tab = requested === 'reports' ? 'profile' : requested;
  const link = {
    tab: tab === 'profile' || tab === 'diary' ? tab : 'tests',
    page: params.get('page') ?? (startParam === 'billing' ? 'billing' : null),
    section: params.get('section'),
    report: params.get('report'),
    id: 0,
  };
  if (link.tab === 'profile' && link.page === 'friends') {
    return { ...link, page: null, section: 'compatibility' };
  }
  return link;
}

export function profileSection({ page, section, report }) {
  if (page === 'portrait' || report) return 'reports';
  if (page && page !== 'billing') return 'settings';
  if (section === 'compatibility' || section === 'friends') return 'compatibility';
  return section === 'settings' ? 'settings' : 'reports';
}
