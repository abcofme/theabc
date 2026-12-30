import { mentionedTests } from '../quest/context.js';
import { matchTests, subjects, themes } from './picker.js';

// Узнаём предмет вопроса, не интерпретируем ответы на психологические тесты.
const topics = [
  [5, /копинг|напряжени|под давлением|справля\S* с трудност|план\S* (?:руша|срыва)|аврал|дедлайн/],
  [6, /уста(?:л|ю|ва|вш|ну)|истощ|выгор|выгора|нет сил|сил нет|без сил|восстанавлив|запас сил|не хватает (?:сил|энергии)/],
  [8, /недостаточно хорош|хуже других|не уверен\S* в себе|самокритик|самоценност|перфекциони|обесцениваю себя/],
  [9, /не (?:радует|нравится) (?:моя )?жизнь|чего (?:я )?хочу от жизни/],
  [10, /друзья|друзьям|друзей|с другом|с подругой|наруша\S* (?:мои )?границ/],
  [11, /умени\S* слушать|не умею слушать|плохо слушаю|слушать (?:людей|других|собеседника)/],
  [13, /ссор|поруг|конфликт|спор(?:ы|им|ить|е|а|ю|ах)? |ругаемся|отстаива\S* сво/],
  [14, /перемен\S* настроени|настроение (?:резко )?меня|скачки настроени|меняет\S* настроение/],
  [15, /тревож|тревог|страх (?:перед|общения)|публичн\S* выступлен/],
  [19, /решени|сомневаюсь|не (?:знаю|могу) (?:что |как )?выбрать|выбор между|определиться|решиться/],
  [20, /принимаю близко к сердцу|переживаю за (?:других|всех)|чувствую чуж/],
  [21, /не умею отказыва|не могу сказать нет|трудно сказать нет|помогаю другим|всем помогаю/],
  [27, /переключени|несколько дел сразу|ритм работы/],
];

export function signals(text = '') {
  const clean = ' ' + text.toLowerCase().replaceAll('ё', 'е').replace(/[^а-яa-z]+/gu, ' ')
    .replace(/(?:^| )(?:не про |не из за |без |нет )стресс\S* |стресса нет /g, ' ') + ' ';
  const found = new Set(mentionedTests(clean));
  for (const [id, pattern] of topics) if (pattern.test(clean)) found.add(id);
  // «Как реагирую на стресс» задаёт цель даже при описании нескольких обстоятельств.
  if (/(?:реагирую на|реакци\S* на|справ\S* со?|разобраться (?:со?|в)) стресс/.test(clean)) return [5];
  return [...found];
}

export function recentSignals(entries = []) {
  const hits = new Map();
  const recent = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 7);
  for (const entry of recent) {
    for (const id of signals([entry.event, entry.reaction, entry.addition].filter(Boolean).join(' '))) {
      hits.set(id, (hits.get(id) || 0) + 1);
    }
  }
  return hits;
}

export function fitRequest(text, catalog, recent) {
  const available = catalog.filter(t => subjects[t.id]);
  const ids = signals(text);
  // Текущий запрос важнее самых частых тем прошлых дней.
  const tests = available.filter(t => text.trim() ? ids.includes(t.id) : recent.has(t.id));
  tests.sort((a, b) => (recent.get(b.id) || 0) - (recent.get(a.id) || 0) ||
    Number(a.passed) - Number(b.passed));
  if (tests.length === 1) return { test: tests[0] };
  if (tests.length > 1) {
    if (!text.trim() && recent.get(tests[0].id) > recent.get(tests[1].id)) return { test: tests[0] };
    return { choices: tests };
  }
  return {};
}

// Один однозначный ответ завершает подбор. Если остаются две цели, показываем
// именно их. Пропуски не повышают вес ни одного теста.
export function clarify(topic, history, catalog, recent) {
  const theme = themes[topic];
  let pool = catalog.filter(t => theme.ids.includes(t.id));
  for (const { question, index } of history) {
    const option = question.options[index];
    if (option) pool = pool.filter(t => option.ids.includes(t.id));
  }
  if (pool.length === 1) return { test: pool[0] };
  pool.sort((a, b) => (recent.get(b.id) || 0) - (recent.get(a.id) || 0) || Number(a.passed) - Number(b.passed));
  if (pool.length <= 2 || history.length >= 2) return { choices: pool };
  const { question } = matchTests(theme, history, pool);
  const options = question.options.map((o, index) => ({ ...o, index }))
    .filter(o => pool.some(t => o.ids.includes(t.id)));
  return options.length > 1 ? { question, options } : { choices: pool };
}
