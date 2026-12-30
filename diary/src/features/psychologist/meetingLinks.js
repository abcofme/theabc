const basePath = import.meta.env?.BASE_URL ?? '/';

export function supportLink(origin, token, base = basePath) {
  const url = new URL(base + '?tab=profile&page=help', origin);
  url.hash = new URLSearchParams({ help: token });
  return url.href;
}

export function inviteCode(input, origin, base = basePath) {
  try {
    const url = new URL(input);
    if (url.origin !== origin || url.pathname !== base) return null;
    const token = new URLSearchParams(url.hash.slice(1)).get('help');
    return token && /^[a-zA-Z0-9_-]{32}$/.test(token) ? token : null;
  } catch { return null; }
}

export function meetingTime(value) {
  const [day, time] = value.split('T');
  return day.split('-').reverse().join('.') + ' · ' + time + ' мск';
}

export const meetingName = kind => kind === 'group' ? 'Группа' : 'Личная встреча';
export const stageName = {
  pending: 'Ждём подтверждения', accepted: 'Запись подтверждена', declined: 'Заявка отклонена', left: 'Запись отменена',
};

export function requestBooking(api, token, alias, consent) {
  return api('/api/cabinet/meetings/book', { method:'POST', body:{token, alias:alias.trim(), consent} });
}
