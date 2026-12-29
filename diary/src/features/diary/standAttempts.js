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
