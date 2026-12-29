import { splitMemory, standSteps } from '../diary/standAttempts.js';
import { ideas, pauseHistory, recentDays } from '../path/observations.js';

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
  const rows = [];
  const seen = new Set();
  const inRange = day => days.some(row => row.day === day);
  function add(row) {
    if (!inRange(row.day) || typeof row.action !== 'string' || !row.action.trim()
      || typeof row.outcome !== 'string' || !row.outcome.trim()) return;
    if (row.entryId) {
      if (known.get(row.entryId)?.portrait_match_score < 0) return;
      const key = row.entryId + ':' + row.action.trim();
      if (seen.has(key)) return;
      seen.add(key);
    }
    rows.push(row);
  }
  for (const entry of entries) {
    const saved = local.find(row => row.entryId === entry.id);
    const journey = entry.journey ?? {};
    const attempt = { entryId: entry.id, source: 'Дневник', concern: journey.concern ?? saved?.concern };
    // Дата ответа может отличаться от даты исходной записи даже на целую неделю.
    const date = entry.date?.slice(0, 10);
    const day = journey.finished_on || journey.attempted_on || saved?.day || date;
    if (journey.attempted !== false) add({ ...attempt, day, action: journey.step, outcome: journey.outcome });
    for (const { step, outcome } of splitMemory(entry.addition).attempts) {
      add({ ...attempt, day: saved?.action === step ? saved.day : date, action: step, outcome });
    }
  }
  for (const row of local) {
    const journey = known.get(row.entryId)?.journey;
    if (journey?.outcome && journey.step === row.action) continue;
    add(row);
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day));
}

export function sleepAndSteps(log, today, entries = []) {
  const days = recentDays(log, today);
  return {
    start: days[0].day,
    history: pauseHistory(log, today),
    topics: groupSteps(allAttempts(days, entries)),
  };
}
