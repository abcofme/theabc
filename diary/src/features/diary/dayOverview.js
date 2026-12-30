import { splitMemory } from './standAttempts.js';
import { situationTopics } from './weekCards.js';

const text = value => typeof value === 'string' ? value.trim() : '';
const normalize = value => value.toLowerCase().replaceAll('ё', 'е').replace(/\s+/gu, ' ').trim();
const groupKey = value => normalize(value).replace(/[ .!…]+$/u, '');

function rowFor(entry) {
  const { id, journey } = entry;
  const event = text(entry.event);
  const reaction = text(entry.reaction);
  const note = text(journey?.note);
  const memory = splitMemory(text(entry.addition));
  const addition = memory.text.trim();
  // Сопоставляем только написанное человеком. Текст вопроса, ответа дневника
  // и автоматически добавленные абзацы о попытках не задают темы.
  const detected = situationTopics({ ...entry, addition });
  const row = { id, entry, event, reaction, addition, note, topics: [], priority: '', steps: [] };
  if (!detected) return row;

  row.priority = text(journey?.priority?.value);
  const topic = row.priority && text(journey.priority.topic);
  row.topics = topic ? [topic, ...detected.filter(label => groupKey(label) !== groupKey(topic))] : detected;

  const step = text(journey?.step);
  const outcome = journey?.attempted === false ? '' : text(journey?.outcome);
  for (const attempt of memory.attempts) {
    if (attempt.step !== step || attempt.outcome !== outcome) row.steps.push({ entryId: id, ...attempt });
  }
  if (step) row.steps.push({ entryId: id, step, outcome });
  return row;
}

function groups(rows, labels) {
  const values = new Map();
  for (const row of rows) {
    for (const label of labels(row)) {
      const key = groupKey(label);
      if (!key) continue;
      if (!values.has(key)) values.set(key, { label, entryIds: [] });
      values.get(key).entryIds.push(row.id);
    }
  }
  return [...values.values()].sort((a, b) => b.entryIds.length - a.entryIds.length);
}

// Дата уже локальная. Порядок задаётся при создании, дополнения и итоги
// остаются у исходной записи даже при более позднем сохранении.
export function dayOverview(entries, day) {
  const rows = entries.filter(entry => entry?.date === day)
    .sort((a, b) => a.id - b.id).map(rowFor);
  return {
    rows,
    topics: groups(rows, row => row.topics),
    priorities: groups(rows, row => [row.priority]),
    steps: rows.flatMap(row => row.steps),
  };
}

export function matchesDayRow(row, query) {
  const needle = normalize(text(query));
  if (!needle) return true;
  return [row.event, row.reaction, row.addition, row.note, row.priority, ...row.topics,
    ...row.steps.flatMap(item => [item.step, item.outcome])]
    .some(field => normalize(field).includes(needle));
}

// Размещаем каждую запись ровно один раз. Если она связывает несколько
// событий, показываем рядом с самой частой общей темой этого дня.
export function daySections({ rows, topics }, favorite, groups) {
  const sectionFor = new Map();
  for (const {label, entryIds} of topics) {
    if (entryIds.length < 2) continue;
    for (const id of entryIds) if (!sectionFor.has(id)) sectionFor.set(id,label);
  }
  // Закрепляем запись вместе с её темой. В самом дневнике порядок не меняется.
  const pinned = rows.find(row => row.id === favorite);
  const ordered = pinned ? [pinned, ...rows.filter(row => row !== pinned)] : rows;
  const sections = new Map();
  const grouped = rows.some(row => groups?.has(row.id));
  for (const row of ordered) {
    const topic = grouped ? groups.get(row.id) || 'Ещё разобрать'
      : sectionFor.get(row.id) || row.topics[0] || '';
    if (!sections.has(topic)) sections.set(topic,{ topic, items:[] });
    sections.get(topic).items.push(row);
  }
  return [...sections.values()];
}
