import { parseISO, subDays } from 'date-fns';
import { FEW_ENTRIES } from '../reports/reportHelpers.js';
import { dayKey, newestEntryFirst, plural } from './utils.js';

export const entriesLabel = n => `${n} ${plural(n, ['запись', 'записи', 'записей'])}`;

// Как в /reports/entries-count с period=week. В кэше могут быть и другие месяцы.
// Итоги заданий относятся к дате исходной записи. Это не дополнительные события.
export function weekProgress(entries, today) {
  const start = dayKey(subDays(parseISO(today), 6));
  const week = entries.filter(e => e.date >= start && e.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || newestEntryFirst(a, b));
  const outcomes = week.filter(e => e.journey?.outcome);
  const remaining = Math.max(0, FEW_ENTRIES - week.length);
  return { start, week, outcomes, remaining };
}
