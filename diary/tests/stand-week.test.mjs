import test from 'node:test';
import assert from 'node:assert/strict';
import { goalPreview, standDeck, standFirst, standLevels, standObservation, standPraise } from '../src/features/diary/weekCards.js';
import { addAttempt, attemptText, splitMemory, standAttempts, standSteps } from '../src/features/diary/standAttempts.js';

const today = '2026-12-29';
const entry = { id: 1, date: today, event: 'Коллега попросил о помощи' };
const prior = { id: 2, date: '2026-12-26', event: 'Попросили задержаться' };
const profile = { categories: [{ tests: [{ id: 21, passed: true, diary_questions: ['Когда мне хочется отказывать?'] }] }] };

const listening = { categories: [{ tests: [{ id: 11, passed: true, diary_questions: ['Когда лучше оставить паузу?'] }] }] };
const fromTest = { ...entry, event: 'абвгд', journey: { test_id: 11, question: 'Что помогло мне услышать собеседника?' } };

test('Открытие из теста и стандартный текст шага сами по себе не доказывают совпадение тем', () => {
  const raw = 'Мой шаг — Найти один пример, когда было иначе. После попытки — стало легче.';
  const note = Object.freeze({ ...fromTest, journey: Object.freeze(fromTest.journey), addition: raw });
  const deck = standDeck([note], listening, today);
  const first = standFirst(deck, today);
  assert.equal(first.context, 'Найти один пример, когда было иначе');
  assert.equal(first.attempt.outcome, 'Стало легче');
  assert.equal(first.question, 'Что из этого хочется повторить?');
  assert.equal(first.focus, undefined);
  assert.equal(standPraise(first, 1, 1), '');
  assert.equal(deck.find(c => c.focus)?.entryIds, undefined);
  assert.equal(standDeck([fromTest], listening, today).find(c => c.focus)?.entryIds, undefined);
  assert.doesNotMatch(JSON.stringify(deck), /абвгд/);
  assert.equal(note.journey.test_id, 11);
  assert.equal(note.addition, raw);
});

test('В сопоставлении участвуют только слова человека, включая обычные дополнения', () => {
  const step = 'Отложить рабочую переписку до утра';
  const addition = attemptText(step, 'Без перемен');
  const notes = [{ ...fromTest, addition }];
  const deck = standDeck(notes, listening, today);
  assert.equal(standObservation(deck), '');
  assert.equal(deck.find(c => c.focus)?.entryIds, undefined);
  assert.equal(standFirst(deck, today).question, 'Что хочется попробовать по-другому?');
  const linked = { ...fromTest, id: 7, addition: addition + '\n\nНаш разговор длился час.' };
  const card = standFirst(standDeck([...notes, linked], listening, today), today);
  assert.deepEqual(card.entryIds, [7]);
  assert.match(card.context, /Разговор/);
  assert.doesNotMatch(card.context, /Переписка|Работа/);
  assert.equal(card.focus.test_id, 11);
  assert.deepEqual(splitMemory('Мой шаг — Свой текст. После попытки — без перемен.'), {
    text: 'Мой шаг — Свой текст. После попытки — без перемен.', attempts: [],
  });
});

test('Несколько отметок сохраняются отдельно. Карта пропускает отклонённую запись вместе с итогом', () => {
  const step = 'Оставить себе десять минут тишины';
  const addition = ['Своё наблюдение', attemptText(step, 'Стало легче'), attemptText(step, 'Стало труднее')].join('\n\n');
  const note = { ...fromTest, addition };
  assert.equal(splitMemory(addition).attempts.length, 2);
  assert.equal(splitMemory(addition).text, 'Своё наблюдение');
  const first = standFirst(standDeck([note], null, today), today);
  assert.equal(first.question, 'Что могло бы сделать этот шаг проще?');
  assert.equal(standFirst(standDeck([{ ...note, portrait_match_score: -1 }], null, today), today).id, 'day');
});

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
  assert.match(standPraise(card, 2, 0), /общая тема/);
  const unique = standDeck([{ ...entry, event: 'Сверкнула молния' }], null, today);
  assert.equal(standObservation(unique), '');
  assert.deepEqual(standFirst(unique, today).entryIds, [1]);
  assert.doesNotMatch(JSON.stringify(unique), /молния/);
  assert.match(standPraise(standFirst(unique, today), 5, 0), /пять записей/);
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

test('Уровни идут по порядку, без попытки или с одной отметкой приоритета нет звезды и завершённой недели', () => {
  const taken = { ...entry, journey: { reviewed: true, step: 'Отдохнуть' } };
  const full = { ...profile, prices: { report: 20 }, balance: 20 };
  for (const change of [{}, { addition: 'Дополнение' }, { journey: { priority: { value: 'Помощь' } } },
    { journey: { note: 'Уточнение' } }, { journey: { attempted: true } }]) {
    assert.deepEqual(standLevels(full, Array(5).fill({ ...taken, ...change })), [true, true, false, false, false]);
  }
  const done = { ...entry, journey: { step: 'Отдохнуть', outcome: 'Без перемен', attempted: true } };
  const history = { ...full, intro: { has_report: true } };
  assert.deepEqual(standLevels(history, Array(4).fill(done)), [true, true, true, false, false]);
  const week = Array(5).fill(done);
  assert.deepEqual(standLevels(history, week), [true, true, true, true, false]);
  assert.deepEqual(standLevels({ ...full, balance: 19 }, week), [true, true, true, false, false]);
  assert.deepEqual(standLevels({ ...full, categories: [...full.categories, { tests: [{}] }] }, week), [true, true, true, false, false]);
  assert.deepEqual(standLevels({ ...full, categories: [] }, week), [false, false, false, false, false]);
  assert.deepEqual(standLevels({ ...full, balance: 0, intro: { has_full_report: true } }, Array(5).fill(entry),
    { [today]: { action: 'Пауза', outcome: 'Стало легче' } }), [true, true, true, true, true]);
});

test('Для разных отчётов берутся свои наблюдения и вопросы, без скрытых записей и вымышленных примеров', () => {
  const attempt = { ...entry, journey: { step: 'Открыть окно', outcome: 'Стало легче', energy: 'Больше' } };
  const week = [attempt, prior, { ...entry, id: 8, event: 'Личное', portrait_match_score: -1 }];
  const energy = goalPreview('energy', week);
  assert.match(energy.question, /меньше/);
  assert.equal(energy.facts.length, 1);
  assert.equal(energy.facts[0].detail, 'Сил стало больше');
  const reaction = goalPreview('effective_reactions', week);
  assert.equal(reaction.facts[0].title, attempt.journey.step);
  assert.equal(reaction.facts[0].detail, attempt.journey.outcome);
  assert.equal(standDeck(week, profile, today).find(c => c.attempt)?.attempt.step, attempt.journey.step);
  assert.match(goalPreview('repeating_events', week).question, /Просьба/);
  assert.deepEqual(goalPreview('competence', []).facts, []);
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
