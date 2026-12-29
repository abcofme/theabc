// Вечернее состояние одно на дату, но к нему могут относиться несколько записей.
// Старые версии полигона сохраняли только последний шаг дня.
export function standSteps(days) {
  return days.slice().reverse().flatMap(row => {
    const saved = (row.attempts ?? []).map(attempt => ({ ...attempt, day: row.day }));
    return row.action && row.outcome && !saved.some(item => item.entryId === row.entryId)
      ? [row, ...saved] : saved;
  });
}

export function addAttempt(row, { entryId, action, outcome, concern }) {
  const attempts = standSteps([row ?? {}]).filter(item => item.entryId && item.entryId !== entryId)
    .map(({ entryId, action, outcome, concern }) => ({ entryId, action, outcome, concern }));
  return [{ entryId, action, outcome, concern }, ...attempts];
}

// Шаг из «Моего пути» уже записан через /memory. Если у той же записи
// есть итог в дневнике, показываем его один раз, с данными сервера.
export function standAttempts({ week, outcomes, steps }) {
  const seen = new Set(outcomes.map(entry => entry.id));
  const days = new Set();
  const rows = [];
  for (const step of steps) {
    if (!step.outcome) continue;
    if (step.entryId) {
      if (seen.has(step.entryId)) continue;
      seen.add(step.entryId);
      rows.push({ ...step, entry: week.find(entry => entry.id === step.entryId) });
    } else if (!days.has(step.day)) {
      days.add(step.day);
      rows.push(step);
    }
  }
  return { rows, count: outcomes.length + rows.length };
}
