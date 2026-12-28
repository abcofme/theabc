// Ссылки из уже отправленных сообщений бота должны открываться и после объединения вкладок.
export function readDeepLink(search, startParam) {
  const params = new URLSearchParams(search);
  // В обучении экран выбирает маршрут по сохранённым действиям, а не ссылка.
  if (['1', 'personal'].includes(params.get('guide'))) return { id: 0, tab: 'tests' };
  const requested = params.get('tab');
  const tab = requested === 'reports' ? 'profile' : requested;
  const link = {
    tab: tab === 'profile' || tab === 'diary' ? tab : 'tests',
    page: params.get('page') ?? (startParam === 'billing' ? 'billing' : null),
    section: params.get('section') ?? (requested === 'reports' ? 'reports' : null),
    report: params.get('report'),
    id: 0,
  };
  if (link.tab === 'profile' && link.page === 'friends') {
    return { ...link, page: null, section: 'compatibility' };
  }
  return link;
}

export function profileSection({ page, section, report, type }) {
  if (page === 'bonuses' || page === 'billing') return null;
  if (page === 'portrait' || report || type) return 'reports';
  if (['install', 'contacts', 'referral', 'offer', 'admin'].includes(page)) return 'settings';
  if (section === 'compatibility' || section === 'friends') return 'compatibility';
  if (['reports', 'general', 'career', 'mine'].includes(section)) return 'reports';
  return section === 'settings' ? 'settings' : null;
}
