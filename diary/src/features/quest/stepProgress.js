import { addAttempt } from '../diary/standAttempts.js';

// «Мой шаг» открывается и из знакомства, и из обычного дневника.
// В обоих случаях окончательное состояние приходит от одной записи.
export function stepProgress(state, entry, today) {
  const { quest, task, log = {} } = state;
  const { id, journey = {} } = entry;
  const related = quest?.entryId === id;
  const linked = task?.entryId === id;
  const patch = {};
  if (!journey?.step) {
    if (linked) patch.task = null;
    if (related && quest.stage === 'return') {
      patch.quest = { ...quest, stage:'step', action:quest.original || quest.action, accepted:null };
    }
    return patch;
  }
  const action = journey.step;
  const concern = journey.concern ?? (related ? quest.concern : undefined);
  const outcome = journey.outcome;
  const day = journey.finished_on || journey.attempted_on || today;
  if (related) {
    patch.quest = { ...quest, original:quest.original || quest.action, action, accepted:quest.accepted || today,
      stage:outcome ? 'week' : 'return', outcome };
  }
  if (linked || (related && (!task || task.outcome || !outcome))) {
    patch.task = { entryId:id, day, action, outcome, concern };
  }
  if (related && concern === 1 && log[quest.day]?.night && (!log[quest.day].nightEntryId || log[quest.day].nightEntryId === id)) {
    patch.log = { ...log, [quest.day]: { ...log[quest.day], nightAction:action, nightEntryId:id } };
  }
  if (outcome) {
    const current = patch.log ?? log;
    const attempts = addAttempt(current[day], { entryId:id, action, outcome, concern });
    patch.log = { ...current, [day]: { ...current[day], attempts } };
  }
  return patch;
}

// Удаление одной записи не затрагивает остальные шаги и утренний текст.
export function withoutEntry(state, id) {
  const patch = {};
  const quest = state.quest?.entryId === id ? state.quest : null;
  if (quest) {
    patch.quest = null;
    if ([quest.action, quest.original].includes(state.goal)) patch.goal = null;
  }
  if (state.task?.entryId === id) patch.task = null;
  for (const [day, data] of Object.entries(state.log ?? {})) {
    const row = { ...data };
    const filtered = row.attempts?.filter(a => a.entryId !== id);
    const night = row.nightEntryId === id || (quest?.concern === 1 && quest.day === day
      && !row.nightEntryId && row.nightAction === quest.action);
    const pause = row.pauseEntryId === id || (quest?.day === day && !row.pauseEntryId
      && (row.pauseAction === quest.action || row.pauseAction === quest.original));
    if (row.entryId !== id && !night && !pause && filtered?.length === row.attempts?.length) continue;
    if (row.entryId === id) for (const key of ['entryId','action','outcome']) delete row[key];
    if (night) for (const key of ['night','nightAction','nightEntryId']) delete row[key];
    if (pause) for (const key of ['unloaded','pauseAction','pauseEntryId']) delete row[key];
    if (filtered) row.attempts = filtered;
    patch.log ??= { ...state.log };
    patch.log[day] = row;
  }
  return patch;
}
