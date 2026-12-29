// В примере не используем идентификатор участника и не запрашиваем общий отчёт.
export const EXAMPLE = { id: 'example', first_name: 'Аня', alias: 'anya', example: true };

export function selectedFriend(friends, selected) {
  if (selected === EXAMPLE.id) return EXAMPLE;
  return friends.find(friend => friend.id === selected)
    ?? friends.find(friend => friend.has_compatibility)
    ?? friends.find(friend => friend.has_portrait)
    ?? friends[0] ?? null;
}

export function inviteUrl(origin, token) {
  const url = new URL('/test/?tab=reports', origin);
  url.hash = new URLSearchParams({ invite: token });
  return url.href;
}
