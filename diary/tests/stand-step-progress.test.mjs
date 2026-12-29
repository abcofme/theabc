import test from 'node:test';
import assert from 'node:assert/strict';
import { addAttempt, nextActions, standSteps, standAttempts } from '../src/features/diary/standAttempts.js';
import { stepProgress, withoutEntry } from '../src/features/quest/stepProgress.js';
import { weekProgress } from '../src/features/diary/reportWeek.js';
import { recordBody, saveRecord } from '../src/features/quest/record.js';

const day = '2026-12-29';
const later = '2027-01-05';
const action = 'Отложить рабочую переписку до утра';
const outcome = nextActions[0];
const entry = { id: 8, date:day, journey:{ step:action, concern:1 } };
const task = { entryId:8, day, action };
const quest = { ...task, concern:1, stage:'return' };
const local = { entryId:null, concern:1, action, outcome };
const log = { [day]: { night:true, nightAction:action, nightEntryId:8, pauseEntryId:8,
  pauseAction:action, unloaded:true, morning:'Проснулся с солнцем', attempts:[local] } };

test('итог через «Мой шаг» завершает подсказку и даёт одну звезду за неделю результата', () => {
  const saved = { ...entry, journey:{ ...entry.journey, attempted:true, attempted_on:day, finished_on:later, outcome } };
  const state = { log, quest, task };
  const done = stepProgress(state, saved, later);
  assert.equal(done.quest.stage, 'week');
  assert.equal(done.task.outcome, outcome);
  const retry = stepProgress(done, saved, later);
  assert.equal(retry.log[later].attempts.length, 1);
  assert.equal(weekProgress([saved], day).outcomes.length, 0);
  const week = weekProgress([saved], later);
  assert.equal(week.week.length, 0);
  assert.equal(week.outcomes.length, 1);
  assert.equal(standAttempts({ ...week, steps:standSteps([done.log[later]]) }).count, 1);
});

test('после отмены нет напоминания, после удаления остаётся утро и отдельный шаг', () => {
  const state = { log, quest, task };
  const patch = stepProgress(state, { id:8, journey:{} }, day);
  assert.equal(patch.quest.stage, 'step');
  assert.equal(patch.task, null);
  const done = stepProgress(state, { ...entry, journey:{ ...entry.journey, outcome } }, day);
  const deleted = withoutEntry(done, 8);
  assert.equal(deleted.task, null);
  assert.equal(deleted.quest, null);
  assert.deepEqual(deleted.log[day], { morning:log[day].morning, attempts:[local] });
  assert.deepEqual(withoutEntry(state, 77), {});
});

test('два самостоятельных решения за день остаются в истории независимо от совпадения текста', () => {
  const attempts = addAttempt(log[day], local);
  const steps = standSteps([{ day, attempts }]);
  assert.equal(steps.length, 2);
  assert.equal(standAttempts({ week:[], outcomes:[], steps }).count, 2);
});

test('новая мысль с теми же словами получает собственный ключ, повторный запрос сохраняет прежний', async () => {
  const rows = new Map();
  const api = async (path, { body }) => {
    assert.equal(path, '/api/diary');
    if (!rows.has(body.guide_run)) rows.set(body.guide_run, { id:rows.size + 1 });
    return { entry:rows.get(body.guide_run) };
  };
  const submit = runId => saveRecord(api, recordBody({ today:day, note:'Вечером много работы', runId }));
  const run = crypto.randomUUID();
  assert.equal((await submit(run)).id, 1);
  assert.equal((await submit(run)).id, 1);
  assert.equal((await submit(crypto.randomUUID())).id, 2);
});
