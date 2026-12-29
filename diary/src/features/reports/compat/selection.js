// В примере не используем идентификатор участника и не запрашиваем общий отчёт.
export const EXAMPLE = { id: 'example', first_name: 'Аня', alias: 'anya', example: true };

export function selectedFriend(friends, selected, example = null) {
  if (example && selected === example.id) return example;
  return friends.find(friend => friend.id === selected) ?? null;
}

export function inviteUrl(origin, token) {
  const url = new URL('/test/?tab=reports', origin);
  url.hash = new URLSearchParams({ invite: token });
  return url.href;
}

export const roles = {friend:'Друг',partner:'Партнёр'};

export function choiceFor(person, role) {
  return person ? {id:person.id, link:person.friendship_id, demoRole:person.example?role:undefined} : null;
}

export function pairedPerson(friends, saved, example = null) {
  const match=selectedFriend(friends,saved?.id,example);
  if (!match || match.friendship_id!==saved.link) return null;
  if (match.example && !['friend','partner'].includes(saved.demoRole)) return null;
  return match;
}
