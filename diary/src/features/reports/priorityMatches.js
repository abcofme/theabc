// Это только подсказки для выбора. Общая тема «Работа» не означает,
// что собеседники, просьба или обстоятельства совпадали.
const signals = [
  /попрос|просил|просит|просьб|просят/, /спорил|поспор|ссор|конфликт/,
  /задач|задани|поруч/, /срок|дедлайн/, /помощ|помог|помоч|поддерж/,
  /совещан|планерк|созвон/, /переписк|чат|сообщени/, /разговор|обсуд|бесед/,
  /проект|презентац|слайд/, /прогул|гуля|погуля/, /задерж|сверхуроч|переработ/,
  /коллег|сотрудник/, /начальник|руководит|шеф/, /родител|мам[аеуойы]|пап[аеуойы]/,
  /друз|подруг|приятел|друг[аоу]?$/, /сон$|усну|бессон|засну|спал/,
];
const skip = /^(сегодня|вчера|просто|было|стало|снова|опять|когда|меня|важн|главн|само|очень|потом|работ|больше|сказа|хотел|перв|тогда|перед|после)/;

function features(event) {
  const tokens = (event ?? '').toLowerCase().replaceAll('ё', 'е').split(/[^а-яa-z]+/);
  const words = new Set();
  for (const word of tokens) {
    if (skip.test(word)) continue;
    const signal = signals.findIndex(pattern => pattern.test(word));
    if (signal >= 0) words.add(signal);
    else if (word.length >= 5) words.add(word.slice(0, 5));
  }
  return words;
}

export function suggestPair(rows) {
  const candidates = rows.filter(r => r.value).map(row => ({ row, words: features(row.event) }));
  let best = null;
  let max = 0;
  for (let i = 0; i < candidates.length; i++) {
    const { row: a, words } = candidates[i];
    for (let j = i + 1; j < candidates.length; j++) {
      const { row: b, words: other } = candidates[j];
      let common = 0;
      for (const part of words) if (other.has(part)) common++;
      if (common < 2) continue;
      const weight = common * 2 + Number(a.value.toLowerCase() !== b.value.toLowerCase());
      if (weight > max) {
        max = weight;
        best = [a.id, b.id];
      }
    }
  }
  return best;
}

export function confirmPair(first, second) {
  const ref = ({ id, version }) => ({ id, version });
  return { first: ref(first), second: ref(second) };
}

export function validPairs(pairs, rows) {
  const versions = new Map(rows.filter(r => r.value).map(r => [r.id, r.version]));
  return pairs.filter(({ first, second }) => [first, second].every(row =>
    versions.has(row.id) && versions.get(row.id) === row.version));
}
