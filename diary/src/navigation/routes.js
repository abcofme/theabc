// Ссылки из уже отправленных сообщений бота должны открываться и после объединения вкладок.
export function readDeepLink(search, startParam, initialTab = 'tests') {
  const params = new URLSearchParams(search);
  const requested = params.get('tab');
  const tab = requested === 'reports' ? 'profile' : requested ?? initialTab;
  const paymentPage = ['billing', 'gifts'].includes(startParam) ? startParam : null;
  const link = {
    tab: tab === 'profile' || tab === 'diary' ? tab : 'tests',
    page: startParam?.startsWith('gift_') ? 'gift' : (params.get('page') ?? paymentPage),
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
  if (['bonuses', 'billing', 'gifts', 'gift'].includes(page)) return null;
  if (page === 'portrait' || report || type) return 'reports';
  if (['install', 'contacts', 'referral', 'offer', 'admin'].includes(page)) return 'settings';
  if (section === 'compatibility' || section === 'friends') return 'compatibility';
  if (['reports', 'general', 'career', 'mine'].includes(section)) return 'reports';
  return section === 'settings' ? 'settings' : null;
}

// В макете прежние переходы из «Я» и бонусов открывают список друзей
// внутри «Отчётов». Сама вкладка «Отчёты» начинается с выбора пары.
export function standTarget(target) {
  if (target.tab !== 'profile' || target.page) return target;
  const section = profileSection(target);
  if (section === 'compatibility') return { ...target, tab: 'reports', openFriends: true };
  return section === 'reports' ? { ...target, tab: 'reports' } : target;
}

export function readStandLink(search) {
  const link = readDeepLink(search, undefined, 'profile');
  const params = new URLSearchParams(search);
  const friends = params.get('page') === 'friends' || link.section === 'friends';
  if (params.get('tab') === 'reports' && !link.page && !friends) return { ...link, tab: 'reports' };
  return standTarget(link);
}
