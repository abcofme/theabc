import { splitMemory, standSteps } from '../diary/standAttempts.js';
import { ideas, measures, morningGroups, recentDays } from '../path/observations.js';

const rating = value => Number.isInteger(value) && value >= 1 && value <= 5;

function average(rows, key) {
  const values = rows.map(row => row[key]).filter(rating);
  return values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) * 10 / values.length) / 10 : null;
}

function groupSteps(steps) {
  const topics = new Map();
  for (const { day, action, outcome, concern, source } of steps) {
    // У старых шагов тема могла не сохраниться или измениться при следующей
    // паузе в тот же день. Стандартные действия относятся к одной теме.
    const known = ideas.findIndex(row => row.slice(1).includes(action));
    const key = known >= 0 ? known : Number.isInteger(concern) && ideas[concern] ? concern : -1;
    if (!topics.has(key)) topics.set(key, new Map());
    const actions = topics.get(key);
    if (!actions.has(action)) actions.set(action, []);
    actions.get(action).push({ day, outcome, ...(source && { source }) });
  }
  return Array.from(topics, ([concern, actions]) => ({ concern, actions: [...actions] }))
    .sort((a, b) => b.actions.length - a.actions.length);
}

// Одна и та же попытка бывает и на устройстве, и в записи. Задание
// дневника и самостоятельный шаг с разным текстом остаются разными.
function allAttempts(days, entries) {
  const local = standSteps(days);
  const known = new Map(entries.map(entry => [entry.id, entry]));
  const rows = new Map();
  function add(row) {
    if (typeof row.action !== 'string' || !row.action.trim()
      || typeof row.outcome !== 'string' || !row.outcome.trim()) return;
    if (row.entryId && known.get(row.entryId)?.portrait_match_score < 0) return;
    const key = row.entryId ? row.entryId + ':' + row.action.trim() : 'local-' + row.day;
    if (!rows.has(key)) rows.set(key, row);
  }
  for (const entry of entries) {
    const day = entry.date?.slice(0, 10);
    if (!days.some(row => row.day === day)) continue;
    const saved = local.find(row => row.entryId === entry.id);
    const attempt = { day, entryId: entry.id, source: 'Дневник', concern: entry.journey?.concern ?? saved?.concern };
    if (entry.journey?.attempted !== false) add({ ...attempt, action: entry.journey?.step, outcome: entry.journey?.outcome });
    for (const { step, outcome } of splitMemory(entry.addition).attempts) add({ ...attempt, action: step, outcome });
  }
  local.forEach(add);
  return [...rows.values()].sort((a, b) => b.day.localeCompare(a.day));
}

export function sleepAndSteps(log, today, entries = []) {
  // Для первого утра недели нужна ещё одна дата, даже на границе года.
  const days = recentDays(log, today);
  const { paired, unpaired } = morningGroups(log, today);
  const mornings = [...paired, ...unpaired];
  const tension = days.filter(row => rating(row.before) && rating(row.after)).reverse();
  const rows = allAttempts(days, entries);
  const marked = new Set([...mornings, ...tension, ...rows].map(row => row.day));
  return {
    start: days[0].day,
    activity: days.map(row => marked.has(row.day)),
    mornings: mornings.length,
    paired: paired.length, unpaired: unpaired.length,
    scores: measures.map(([key,,,, label]) => ({
      key, label: key === 'contact' ? 'С близкими' : label,
      all: average(mornings, key), paired: average(paired, key), unpaired: average(unpaired, key),
      pairedCount: paired.filter(row => rating(row[key])).length,
      unpairedCount: unpaired.filter(row => rating(row[key])).length,
    })),
    tension, topics: groupSteps(rows),
  };
}
