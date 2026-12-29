import { FEW_ENTRIES } from '../reports/reportHelpers.js';
import { format, parseISO, subDays } from 'date-fns';

export const concerns = ['Стресс', 'Мешает уснуть', 'Выгорание', 'Негативные мысли'];
export const ideas = [
  ['Что в этой ситуации зависит от тебя?', 'Выбрать одно дело на десять минут', 'Уточнить у близкого, может ли он выслушать'],
  ['К чему можно вернуться уже завтра?', 'Записать первое дело на утро', 'Отложить рабочую переписку до утра'],
  ['От чего хочется отдохнуть?', 'Оставить себе десять минут тишины', 'Перенести одно необязательное дело'],
  ['Какие факты стоит добавить к этой мысли?', 'Найти один пример, когда было иначе', 'Сказать себе то, что сказал бы другу'],
];

const date = d => format(d, 'yyyy-MM-dd');

export function recentDays(log, today, count = 7) {
  return Array.from({ length: count }, (_, i) => {
    const day = date(subDays(parseISO(today), count - 1 - i));
    return { day, ...log?.[day] };
  });
}

export function levels(profile, entries, marked = false, report = false) {
  const intro = profile.intro ?? {};
  return [
    profile.passed_tests > 0, Boolean(intro.has_entry || entries.length),
    Boolean(intro.has_outcome || marked || entries.some(e => e.journey?.outcome)),
    Boolean(entries.length >= FEW_ENTRIES || report || intro.has_report), Boolean(intro.has_report || report),
  ];
}

// Восстанавливаем только описанные события. Из старых баллов не выводим,
// что происходило ночью или как человек чувствовал себя утром.
const text = value => typeof value === 'string' ? value.trim() : '';

export function pauseHistory(log, today, count = 7) {
  const days = recentDays(log, today, count + 1);
  const rows = [];
  for (let i = count; i > 0; i--) {
    const row = days[i];
    const previous = days[i - 1];
    // Если есть следующее утро, этот вечер уже показан вместе с ним.
    const night = row.night === true;
    if (night && !text(days[i + 1]?.morning)) {
      rows.push({ day: row.day, evening: { day: row.day, action: text(row.nightAction) } });
    }
    if (row.unloaded && (!night || (row.pauseAction && row.pauseAction !== row.nightAction && row.concern !== 1))) {
      const action = text(row.pauseAction) || (!row.outcome && text(row.action));
      rows.push({ day: row.day, pause: action || concerns[row.concern] || 'Разгрузка' });
    }
    const morning = text(row.morning);
    if (morning) {
      const evening = previous.night === true
        ? { day: previous.day, action: text(previous.nightAction) } : null;
      rows.push({ day: row.day, morning, evening });
    }
  }
  return rows;
}

export function morningReturn(log, today, task, entries, hour) {
  const [last, current] = recentDays(log, today, 2);
  if (text(current.morning)) return null;
  const fromEntry = entries.find(e => e.date === last.day && e.journey?.concern === 1
    && e.journey?.step && (e.portrait_match_score ?? 0) >= 0);
  const nightly = last.night === true;
  if (!nightly && !fromEntry && !(hour < 12 && (log?.[last.day] || entries.some(e => e.date === last.day)))) return null;
  const action = text(last.nightAction) || fromEntry?.journey.step
    || (nightly && task?.day === last.day && task.concern === 1 && task.action);
  return action ? 'Вчера перед сном · ' + action : nightly ? 'Вчера была вечерняя разгрузка' : 'Что запомнилось с утра?';
}
