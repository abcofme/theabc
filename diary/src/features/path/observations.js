import { FEW_ENTRIES } from '../reports/reportHelpers.js';
import { addDays, format, parseISO, subDays } from 'date-fns';

export const concerns = ['Стресс', 'Мешает уснуть', 'Выгорание', 'Негативные мысли'];
export const ideas = [
  ['Что в этой ситуации зависит от тебя?', 'Выбрать одно дело на десять минут', 'Уточнить у близкого, может ли он выслушать'],
  ['К чему можно вернуться уже завтра?', 'Записать первое дело на утро', 'Отложить рабочую переписку до утра'],
  ['От чего хочется отдохнуть?', 'Оставить себе десять минут тишины', 'Перенести одно необязательное дело'],
  ['Какие факты стоит добавить к этой мысли?', 'Найти один пример, когда было иначе', 'Сказать себе то, что сказал бы другу'],
];

export const measures = [
  ['sleep', 'Как спалось?', 'Беспокойно', 'Хорошо', 'Сон'],
  ['energy', 'Сколько сейчас сил?', 'Мало', 'Много', 'Силы'],
  ['clarity', 'Насколько ясны мысли?', 'Путаются', 'Всё ясно', 'Ясность'],
  ['contact', 'Как прошёл разговор с близкими?', 'Трудно', 'Легко', 'Общение'],
];

const valid = n => Number.isInteger(n) && n > 0 && n <= 5;
const avg = values => values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) * 10 / values.length) / 10 : null;
const date = d => format(d, 'yyyy-MM-dd');

// Заголовок дневника и открытый график показывают одну и ту же отметку за день.
export function dailyMark(row) {
  const sleep = valid(row?.sleep);
  if (valid(row?.before) && valid(row.after) && (!sleep || row.lastMark !== 'sleep')) {
    return { metric: 'after', hint: `Напряжение ${row.before} → ${row.after}` };
  }
  return { metric: 'sleep', hint: sleep ? `Сон · ${row.sleep} из 5` : 'Сон и состояние' };
}

export function recentDays(log, today, count = 7) {
  return Array.from({ length: count }, (_, i) => {
    const day = date(subDays(parseISO(today), count - 1 - i));
    return { day, ...log?.[day] };
  });
}

// Вечер и следующее утро могут относиться к разным неделям.
export function nightPairs(log, today) {
  const values = recentDays(log, today, 30).filter(row => valid(row.sleep));
  const pairs = values.filter(row => log[date(addDays(parseISO(row.day), -1))]?.night);
  return { all: avg(values.map(r => r.sleep)), paired: avg(pairs.map(r => r.sleep)), count: pairs.length };
}

export function insight(before, after) {
  const diff = before - after;
  if (!valid(before) || !valid(after)) return '';
  if (!diff) return 'Напряжение осталось на той же отметке. Можно просто оставить мысль здесь.';
  return diff > 0 ? 'Сейчас тебе чуть спокойнее. Что изменилось, когда удалось выразить мысль?'
    : 'Сейчас напряжение выше. Можем остановиться и вернуться к этому, когда будет удобнее.';
}

export function levels(profile, entries, marked = false, report = false) {
  const intro = profile.intro ?? {};
  return [
    profile.passed_tests > 0, Boolean(intro.has_entry || entries.length),
    Boolean(intro.has_outcome || marked || entries.some(e => e.journey?.outcome)),
    Boolean(entries.length >= FEW_ENTRIES || report || intro.has_report), Boolean(intro.has_report || report),
  ];
}

// Утро относится только к непосредственно предшествующему вечеру.
// Отсутствие отметки о паузе не доказывает, что человек её не делал.
export function morningGroups(log, today, count = 7) {
  const range = recentDays(log, today, count + 1);
  const paired = [], unpaired = [];
  range.slice(1).forEach((row, i) => {
    if (valid(row.sleep)) (range[i].night === true ? paired : unpaired).push(row);
  });
  return { paired, unpaired };
}

export function morningReturn(log, today, task, entries, hour) {
  const [last, current] = recentDays(log, today, 2);
  if (valid(current.sleep)) return null;
  const fromEntry = entries.find(e => e.date === last.day && e.journey?.concern === 1
    && e.journey?.step && (e.portrait_match_score ?? 0) >= 0);
  const nightly = last.night === true;
  if (!nightly && !fromEntry && !(hour < 12 && (log?.[last.day] || entries.some(e => e.date === last.day)))) return null;
  const action = last.nightAction || fromEntry?.journey.step
    || (nightly && task?.day === last.day && task.action)
    || (nightly && last.action);
  return action ? 'Вчера перед сном · ' + action : nightly ? 'Вчера была вечерняя разгрузка' : 'Отметь сон по шкале от 1 до 5';
}

export function sleepSummary(log, today) {
  const { paired, unpaired } = morningGroups(log, today, 30);
  const score = rows => rows.length ? avg(rows.map(row => row.sleep)).toLocaleString('ru-RU') + ' из 5 (' + rows.length + ')' : 'нет отметок';
  if (!paired.length && !unpaired.length) return 'Отметь сон утром после разгрузки и в другие дни, чтобы сравнить оценки.';
  return 'Сон за 30 дней. После разгрузки — ' + score(paired) + '. Без отметки о разгрузке — ' + score(unpaired)
    + '. В скобках число утренних оценок.' + (paired.length && unpaired.length ? ' По ним нельзя судить о причинах.' : '');
}
