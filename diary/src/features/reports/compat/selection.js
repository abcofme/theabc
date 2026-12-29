export function inviteUrl(origin, token) {
  const url = new URL('/test/?tab=reports', origin);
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
