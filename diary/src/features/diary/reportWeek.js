import { format, parseISO, subDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import { FEW_ENTRIES } from '../reports/reportHelpers.js';
import { dayKey, newestEntryFirst, plural } from './utils.js';

export const entriesLabel = n => `${n} ${plural(n, ['запись', 'записи', 'записей'])}`;
export const starsLabel = n => `${n} ${plural(n, ['звезда', 'звезды', 'звёзд'])}`;

export function weekRange(start, end) {
  const withinMonth = start.slice(0, 7) === end.slice(0, 7);
  const from = format(parseISO(start), withinMonth ? 'd' : 'd MMM', { locale: ru });
  const to = format(parseISO(end), withinMonth ? 'd MMMM' : 'd MMM', { locale: ru });
  return `${from}–${to}`;
}

// Одна строка даты объединяет все её записи. Несколько диалогов в один день
// остаются отдельными событиями для отчётов.
export function groupWeekDays(week) {
  const days = new Map();
  for (const entry of week) {
    if (!days.has(entry.date)) days.set(entry.date, []);
    days.get(entry.date).push(entry);
  }
  return Array.from(days, ([date, entries]) => ({ date, entries }));
}

// Как в /reports/entries-count с period=week. В кэше могут быть и другие месяцы.
// Итоги заданий относятся к дате исходной записи. Это не дополнительные события.
export function weekProgress(entries, today) {
  const start = dayKey(subDays(parseISO(today), 6));
  const week = entries.filter(e => e.date >= start && e.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || newestEntryFirst(a, b));
  const outcomes = entries.filter(e => {
    const day = e.journey?.finished_on || e.journey?.attempted_on || e.date;
    return e.journey?.outcome && day >= start && day <= today;
  }).sort((a, b) => (b.journey.finished_on || b.journey.attempted_on || b.date)
    .localeCompare(a.journey.finished_on || a.journey.attempted_on || a.date) || newestEntryFirst(a, b));
  const remaining = Math.max(0, FEW_ENTRIES - week.length);
  return { start, week, outcomes, remaining };
}
