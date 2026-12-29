import { format, parseISO, subDays } from 'date-fns';

export function periods(today) {
  const offset = n => format(subDays(parseISO(today), n), 'yyyy-MM-dd');
  return [{ start:offset(13), end:offset(7) }, { start:offset(6), end:today }];
}

const key = value => value?.trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g,' ');

export function compareWeeks(rows, today) {
  const weeks = periods(today).map(period => {
    const entries = rows.filter(row => row.date >= period.start && row.date <= period.end);
    const marked = entries.filter(row => key(row.value));
    return { ...period, count:entries.length, marked };
  });
  const comparable = weeks[1].marked.flatMap(now => {
    if (!key(now.topic)) return [];
    const earlier = weeks[0].marked.find(row => key(row.topic) === key(now.topic));
    return earlier ? [{ topic:now.topic, earlier:earlier.value, now:now.value, same:key(earlier.value) === key(now.value) }] : [];
  });
  return { weeks, pair:comparable.find(p => !p.same) || comparable[0] };
}
