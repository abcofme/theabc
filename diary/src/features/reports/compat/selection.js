export const invitationsPath = import.meta.env?.BASE_URL === '/test/' ? '/api/test-friends' : '/api/invitations';

export function inviteUrl(origin, token, base = import.meta.env?.BASE_URL ?? '/') {
  const url = new URL(base + '?tab=reports', origin);
  url.hash = new URLSearchParams({ invite: token });
  return url.href;
}

export const roles = {friend:'Друг',partner:'Партнёр'};

export function choiceFor(person) {
  return person?.friendship_id ? {id:person.id, link:person.friendship_id} : null;
}

export function pairedPerson(friends, saved) {
  if (!saved?.link) return null;
  return friends.find(friend => friend.id === saved.id && friend.friendship_id === saved.link) ?? null;
}
