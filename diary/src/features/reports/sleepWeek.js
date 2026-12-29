import { standAttempts, standSteps } from '../diary/standAttempts.js';
import { ideas, measures, recentDays } from '../path/observations.js';

const rating = value => Number.isInteger(value) && value >= 1 && value <= 5;

function average(rows, key) {
  const values = rows.map(row => row[key]).filter(rating);
  return values.length ? Math.round(values.reduce((sum, n) => sum + n, 0) * 10 / values.length) / 10 : null;
}

function groupSteps(steps) {
  const topics = new Map();
  for (const { day, action, outcome, concern } of steps) {
    // У старых шагов тема могла не сохраниться или измениться при следующей
    // паузе в тот же день. Стандартные действия относятся к одной теме.
    const known = ideas.findIndex(row => row.slice(1).includes(action));
    const key = known >= 0 ? known : Number.isInteger(concern) && ideas[concern] ? concern : -1;
    if (!topics.has(key)) topics.set(key, new Map());
    const actions = topics.get(key);
    if (!actions.has(action)) actions.set(action, []);
    actions.get(action).push({ day, outcome });
  }
  return Array.from(topics, ([concern, actions]) => ({ concern, actions: [...actions] }))
    .sort((a, b) => b.actions.length - a.actions.length);
}

export function sleepAndSteps(log, today) {
  // Для первого утра недели нужна ещё одна дата, даже на границе года.
  const range = recentDays(log, today, 8);
  const days = range.slice(1);
  const mornings = days.filter(row => rating(row.sleep));
  const paired = days.filter((row, i) => rating(row.sleep) && range[i].night === true);
  const tension = days.filter(row => rating(row.before) && rating(row.after)).reverse();
  const steps = standSteps(days).filter(row => typeof row.action === 'string' && row.action.trim()
    && typeof row.outcome === 'string' && row.outcome.trim());
  const { rows } = standAttempts({ week: [], outcomes: [], steps });
  const marked = new Set([...mornings, ...tension, ...rows].map(row => row.day));
  return {
    start: days[0].day,
    activity: days.map(row => marked.has(row.day)),
    mornings: mornings.length,
    paired: paired.length,
    scores: measures.map(([key,,,, label]) => ({
      key, label: key === 'contact' ? 'С близкими' : label,
      all: average(mornings, key), paired: average(paired, key),
    })),
    tension, topics: groupSteps(rows),
  };
}
