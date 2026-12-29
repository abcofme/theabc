export const priorities = {
  care: 'Поддержка', pause: 'Пауза', freedom: 'Свобода',
  clarity: 'Ясность', closeness: 'Близость', other: 'Другое',
};

export function comparison({ mine, other, mine_focus: a, other_focus: b } = {}) {
  if (!mine?.trim() || !other?.trim()) return null;
  const clean = text => text.trim().toLocaleLowerCase('ru').replace(/\s+/gu, ' ');
  if (clean(mine) === clean(other)) {
    return 'Ваши ответы совпали. Как воплотить это в жизни?';
  }
  if (a && b && a !== 'other' && b !== 'other' && priorities[a] && priorities[b]) {
    if (a === b) return 'Для обоих важна ' + priorities[a].toLowerCase() + '. Как каждый из вас это понимает?';
    return 'У вас разные акценты. Как совместить «' + priorities[a] + '» и «' + priorities[b] + '»?';
  }
  const significant = text => clean(text).match(/[\p{L}]{5,}/gu) || [];
  const words = new Set(significant(other));
  const common = significant(mine).find(word => words.has(word));
  if (common) return 'В обоих ответах есть слово «' + common + '». Что оно значит для каждого из вас?';
  return 'Вы ответили по-разному. Что из ответа другого хочется попробовать вместе?';
}

// Склонение сохраняем и в старых отчётах. Подписи из профиля остаются за пределами Markdown.
export function reportText(content) {
  const cases = { 'ь':'', 'я':'а', 'ю':'у', 'ем':'ом', 'е':'е' };
  return content.replace(/(?<!\p{L})пользовател(ем|ь|я|ю|е)\s*№?\s*([12])(?!\d)/giu,
    (match, suffix, index) => (match.startsWith('П') ? 'Игрок' : 'игрок') +
      cases[suffix.toLowerCase()] + (index === '1' ? ' ①' : ' ②'));
}

export function sides(side, mine, other) {
  const self = mine ? 'Ты · ' + mine : 'Ты';
  return side === 2 ? [other, self] : [self, other];
}
