import test from 'node:test';
import assert from 'node:assert/strict';
import { standDeck, standFirst, standLevels, standObservation, standPraise } from '../src/features/diary/weekCards.js';
import { addAttempt, standAttempts, standSteps } from '../src/features/diary/standAttempts.js';

const today = '2026-12-29';
const entry = { id: 1, date: today, event: 'Коллега попросил о помощи' };
const prior = { id: 2, date: '2026-12-26', event: 'Попросили задержаться' };
const profile = { categories: [{ tests: [{ id: 21, passed: true, diary_questions: ['Когда мне хочется отказывать?'] }] }] };

test('Открывается карта из результата и записи, точный вопрос можно передать в дневник', () => {
  const deck = standDeck([entry], profile, today);
  const card = standFirst([...deck, { ai: true, id: 'guest-example', entryIds: [1, 2] }], today);
  assert.deepEqual(card.entryIds, [1]);
  assert.deepEqual(card.focus, { test_id: 21, question: 'Когда мне хочется отказывать?' });
  assert.match(standPraise(card, 1, 0), /с тестом/);
  assert.match(standObservation(deck), /Просьба/);
  assert.equal(standPraise({ ai: true, id: 'guest-example' }, 5, 2), '');
});

test('Реальный повтор виден в обзоре. Случайные подсказки не придумывают тему', () => {
  const deck = standDeck([prior, entry], null, today);
  const card = standFirst(deck, today);
  assert.deepEqual(card.entryIds, [1, 2]);
  assert.match(standObservation(deck), /В двух записях.*Просьба/);
  assert.match(standPraise(card, 2, 0), /повтор/);
  const unique = standDeck([{ ...entry, event: 'Сверкнула молния' }], null, today);
  assert.equal(standObservation(unique), '');
  assert.deepEqual(standFirst(unique, today).entryIds, [1]);
  assert.doesNotMatch(JSON.stringify(unique), /молния/);
  assert.match(standPraise(standFirst(unique, today), 5, 0), /неделя собрана/);
  assert.match(standPraise(standFirst(unique, today), 3, 1), /звезда/);
});

test('Приоритеты сравниваются только по совпавшим темам. Скрытые записи не попадают в карту', () => {
  const a = { ...entry, journey: { priority: { topic: 'Дело', value: 'Свобода' } } };
  const b = { ...prior, journey: { priority: { topic: ' дело ', value: 'Поддержка' } } };
  assert.match(standObservation(standDeck([a, b], null, today)), /приоритеты разные/);
  assert.match(standObservation(standDeck([a, { ...b, journey: a.journey }], null, today)), /совпал/);
  const blocked = standDeck([{ ...a, portrait_match_score: -1 }, { ...b, addition: 'Не хочу жить' }], null, today);
  assert.equal(standObservation(blocked), '');
  assert.equal(standFirst(blocked, today).id, 'day');
});

test('Принятие шага не равно уточнению. Ранний отчёт не закрывает четвёртый уровень', () => {
  const taken = { ...entry, journey: { reviewed: true, step: 'Отдохнуть' } };
  assert.deepEqual(standLevels(profile, [taken]), [true, true, false, false, false]);
  for (const change of [{ addition: 'Дополнение' }, { journey: { priority: { value: 'Помощь' } } },
    { journey: { note: 'Уточнение' } }, { journey: { outcome: 'Без перемен' } }]) {
    assert.ok(standLevels(profile, [{ ...taken, ...change }])[2]);
  }
  const history = { ...profile, intro: { has_report: true } };
  assert.deepEqual(standLevels(history, Array(4).fill(entry)), [true, true, false, false, true]);
  assert.deepEqual(standLevels(history, Array(5).fill(entry), { [today]: { action: 'Пауза', outcome: 'Стало легче' } }),
    [true, true, true, true, true]);
});

test('Самостоятельный шаг переживает сохранение связанного в тот же день и не дублируется', () => {
  const local = { action: 'Пауза', outcome: 'Стало легче', entryId: null };
  const linked = { action: 'Прогулка', outcome: 'Без перемен', entryId: 1 };
  const attempts = addAttempt(local, linked);
  const steps = standSteps([{ day: today, ...linked, attempts }]);
  assert.equal(standAttempts({ week: [entry], steps, outcomes: [] }).count, 2);
  const newer = standSteps([{ day: today, ...local, attempts, outcome: 'Стало труднее' }]);
  assert.equal(newer.length, 2);
  assert.equal(newer.find(s => !s.entryId).outcome, 'Стало труднее');
});
