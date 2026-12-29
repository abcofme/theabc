import { ideas } from '../path/observations.js';

export const outcomes = ['Стало легче', 'Без перемен', 'Стало труднее'];

export function attemptText(step, outcome) {
  return 'Мой шаг — ' + step + '. После попытки — ' + outcome.toLowerCase() + '.';
}

// /memory добавляет итог отдельным абзацем. Учитываем только точные
// сочетания кнопок знакомства, остальные дополнения остаются словами автора.
export function splitMemory(addition) {
  const attempts = [];
  const paragraphs = (addition ?? '').split('\n\n').filter(text => {
    if (!text.startsWith('Мой шаг — ')) return true;
    for (const [, ...steps] of ideas) {
      for (const step of steps) {
        const outcome = outcomes.find(value => text === attemptText(step, value));
        if (outcome) {
          attempts.push({ step, outcome });
          return false;
        }
      }
    }
    return true;
  });
  return { text: paragraphs.join('\n\n'), attempts };
}

// Вечернее состояние одно на дату, но к нему могут относиться несколько записей.
// Старые версии полигона сохраняли только последний шаг дня.
export function standSteps(days) {
  return days.slice().reverse().flatMap(row => {
    const saved = (row.attempts ?? []).map(attempt => ({ ...attempt, day: row.day }));
    if (!row.action || !row.outcome) return saved;
    // У дня один самостоятельный шаг и любое число шагов с разными записями.
    // Последняя отметка важнее старого снимка в attempts.
    if (row.entryId) return saved.some(item => item.entryId === row.entryId) ? saved : [row, ...saved];
    return [row, ...saved.filter(item => item.entryId)];
  });
}

export function addAttempt(row, { entryId, action, outcome, concern }) {
  const attempts = standSteps([row ?? {}]).filter(item => item.entryId !== entryId)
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
