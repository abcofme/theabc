import test from 'node:test';
import assert from 'node:assert/strict';
import { situationLabel, weekCards, weekPrompt, drawCard } from '../src/features/diary/weekCards.js';

const today = '2026-12-29';
const yesterday = '2026-12-28';
const entry = { id: 2, date: today, event: 'Коллега попросил помочь с договором.', portrait_match_score: null };
const help = {
  id: 21, passed: true, result_text: '## Баланс своих и чужих интересов\nПодробный разбор',
  diary_questions: ['Что мешает мне отказать?', 'Как я решаю, кому помочь?'],
};
const profile = { categories: [{ tests: [help] }] };

test('Карта дня стабильна при изменении данных, даже без записей есть выбор', () => {
  const cards = weekCards([], null, today);
  assert.equal(cards[0].title, 'Карта дня');
  assert.deepEqual(cards[0], weekCards([entry], profile, today)[0]);
  assert.notEqual(cards[0].question, weekCards([], null, yesterday)[0].question);
  assert.ok(new Set(cards.map(c => c.question)).size >= 3);
  assert.ok(cards.every(c => c.context && c.question.endsWith('?') && !c.focus && !c.dates));
});

test('Учитываются слова человека, в том числе из старых полей и дополнений', () => {
  assert.equal(situationLabel(entry), 'Просьба');
  assert.equal(situationLabel({ reaction: 'Думала о работе' }), 'Работа');
  assert.equal(situationLabel({ addition: 'Пошли гулять' }), 'Прогулка');
  assert.equal(situationLabel({ journey: { note: 'Нужен ОТДЫХ' } }), 'Отдых');
  assert.equal(situationLabel({ event: 'Спортивный зал', journey: { question: 'Что на работе?' } }), 'Запись');
  assert.equal(situationLabel({ portrait_match_explanation: 'Разговор', suggestion: { step: 'Отдохни' } }), 'Запись');
});

test('Две разные темы связывает актуальный тест, в фокус попадает точный вопрос', () => {
  const prior = { id: 1, date: yesterday, event: 'Помогла Вере', journey: { test_id: 21, question: 'Старый вопрос?' } };
  const cards = weekCards([prior, entry], profile, today);
  assert.deepEqual(cards, weekCards([entry, prior], profile, today));
  assert.equal(cards.length, new Set(cards.map(c => c.id)).size);
  const card = cards.find(c => c.focus);
  assert.deepEqual(card.dates, [today, yesterday]);
  assert.match(card.context, /Просьба.*Помощь.*Баланс своих и чужих интересов/);
  assert.ok(help.diary_questions.includes(card.question));
  assert.deepEqual(card.focus, { test_id: 21, question: card.question });
  assert.doesNotMatch(JSON.stringify(cards), /Вере|договором|Старый вопрос|Подробный разбор/);
  const reset = { categories: [{ tests: [{ ...help, passed: false }] }] };
  assert.ok(!weekCards([prior], reset, today).some(c => c.focus));
});

test('Повторяющаяся тема учитывает две даты и отметки без требования пройти тест', () => {
  const notes = [
    { ...entry, journey: { energy: 'Больше' } },
    { ...entry, id: 1, journey: { energy: 'Столько же' } },
    { id: 3, date: yesterday, event: 'Меня опять попросили о встрече', journey: { energy: 'Меньше' } },
  ];
  const card = weekCards(notes, null, today).find(c => c.dates?.length === 2);
  assert.deepEqual(card.dates, [today, yesterday]);
  assert.match(card.context, /Просьба.*Больше.*Меньше/);
  assert.equal(card.focus, undefined);
});

test('Силы после разных событий сопоставляются только по двум отметкам', () => {
  const walk = { id: 1, date: yesterday, event: 'Прогулка', journey: { energy: 'Больше' } };
  assert.ok(!weekCards([entry, walk], null, today).some(c => c.dates?.length === 2));
  const notes = [{ ...entry, journey: { energy: 'Меньше' } }, walk];
  const pair = weekCards(notes, null, today).find(c => c.dates?.length === 2);
  assert.match(pair.context, /Просьба.*меньше.*Прогулка.*больше/);
});

test('Только принятое задание даёт вопрос о шаге, отметка отделена от намерения', () => {
  const step = 'Обсудить договор с Верой';
  const before = weekCards([{ ...entry, suggestion: { step } }], null, today);
  assert.deepEqual(before, weekCards([entry], null, today));
  const open = weekCards([{ ...entry, journey: { step } }], null, today);
  const done = weekCards([{ ...entry, journey: { step, outcome: 'Без перемен' } }], null, today);
  assert.ok(open.some(c => c.question.includes('случай попробовать')));
  assert.ok(done.some(c => c.context.includes('Без перемен')));
  assert.doesNotMatch(JSON.stringify([open, done]), /Верой/);
});

test('Отклонённые записи и явные признаки кризиса не влияют на карточки', () => {
  const skipped = [
    { ...entry, portrait_match_score: -1, journey: { step: 'Закрыть чат', test_id: 21 } },
    { ...entry, id: 1, addition: 'Я не хочу жить' },
  ];
  assert.deepEqual(skipped.map(situationLabel), ['Запись', 'Запись']);
  assert.deepEqual(weekCards(skipped, profile, today), weekCards([], profile, today));
});

test('Две записи за один день остаются доступны отдельно при сравнении общих тем', () => {
  const entries = [
    { id: 8, date: today, event: 'После работы устала. Что помогает мне сохранять силы?' },
    { id: 7, date: today, event: 'Устала из-за разговора с коллегой' },
  ];
  assert.equal(situationLabel(entries[0]), 'Работа');
  const pair = weekCards(entries, profile, today).find(c => c.id.startsWith('pair-'));
  assert.deepEqual(pair.dates, [today]);
  assert.deepEqual(pair.entryIds, [8, 7]);
  assert.match(pair.context, /Работа.*Усталость/);
});

test('В обзоре приоритет у пары записей, затем у вопроса из связанного теста', () => {
  const second = { id: 1, date: yesterday, event: 'Друг попросил о помощи' };
  const cards = weekCards([entry, second], profile, today);
  assert.equal(weekPrompt(cards).id, 'pair-Просьба');
  assert.deepEqual(weekPrompt(cards).entryIds, [2, 1]);
  assert.equal(cards[0].id, 'day');
  assert.equal(weekPrompt(weekCards([entry], profile, today)).focus.test_id, 21);
  assert.equal(weekPrompt(weekCards([entry], null, today)).id, 'theme-Просьба');
  assert.equal(weekPrompt(weekCards([], profile, today)).id, 'test-21');
  assert.equal(weekPrompt(weekCards([], null, today)).id, 'day');
});

test('Из сравнения можно перейти к связи Огонька и к вопросу дня без повторов', () => {
  const pair = { id: 'pair-Сон', dates: [today, yesterday] };
  const day = { id: 'day' };
  const insight = { id: 'ai', ai: true };
  const deck = [day, pair, insight];
  const drawn = drawCard(deck, [pair.id], pair);
  assert.deepEqual(drawn, [pair.id, insight.id]);
  const all = drawCard(deck, drawn, insight);
  assert.deepEqual(all, [pair.id, insight.id, day.id]);
  assert.deepEqual(drawCard(deck, all, day), [day.id, insight.id]);
  assert.deepEqual(drawCard([day, pair], [day.id], day), [day.id, pair.id]);
});
