import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themes } from '../src/features/diary/picker.js';
import { selection } from '../src/features/quest/quiz.js';
import { hintFor, situation, recommend } from '../src/features/quest/context.js';
import { recordBody, saveRecord } from '../src/features/quest/record.js';

test('начинаем с ситуации в черновике, пустой текст сохраняет исходную тему', () => {
  for (const [note, concern, topic] of [['Нет ответа в переписке', 1, 1], ['Не успеваю сдать проект', 3, 3],
    ['Боюсь ошибки', 0, 0], ['Очень устал', 0, 2], ['', 1, 2], ['', 3, 0]]) {
    const hint = hintFor(note);
    assert.equal(situation(hint, concern).topic, topic);
    assert.ok(Number.isInteger(hint));
  }
});

test('основы слов не срабатывают внутри случайных слов и не меняют исходную тему', () => {
  for (const note of ['Сначала всё было нормально', 'Весна', 'Соната', 'Заснеженный лес',
    'Вдруг похолодало', 'Спортивный зал', 'Не хватает разрешения', 'Недостаточно времени',
    'Не могу начать', 'Начальная школа', 'Устав школы', 'Написать книгу']) {
    assert.equal(hintFor(note), 0, note);
  }
});

test('различаем рабочую задачу, сообщение собеседнику и сон даже рядом со знаками препинания', () => {
  for (const [note, expected] of [
    ['Написать отчёт не успеваю', 'сроки'], ['Написать отчёт', 'работа'],
    ['Не знаю, как написать ему', 'переписка'], ['Мне написала подруга', 'переписка'],
    ['В чате: «Привет!»', 'переписка'], ['Долгий спор.', 'спор'], ['Разговор с другом', 'разговор'],
    ['Две ночи без сна!', 'сон'], ['Перед сном', 'сон'], ['Ночью\nне спится', 'сон'],
    ['«СОН»', 'сон'], ['Не могу заснуть.', 'сон'], ['Сначала не замечал, что устаю', 'усталость'],
  ]) assert.equal(situation(hintFor(note), 0).label, expected, note);
});

test('когда вопросы пропущены, ситуация помогает различить все 20 тестов', () => {
  const examples = [
    ['Как мне вступить в разговор?', 2], ['Какое первое впечатление я произвожу?', 3],
    ['Какую профессию выбрать?', 4], ['Как справиться со стрессом на работе?', 5],
    ['После работы совсем нет сил', 6], ['Не могу уснуть из-за работы', 6],
    ['Постоянно сравниваю себя с коллегами', 8], ['Задумался о смысле жизни', 9],
    ['Как отстоять личные границы с друзьями?', 10], ['Я перебиваю собеседника', 11],
    ['Моя роль в команде', 12], ['Поссорились с другом в переписке', 13],
    ['На работе часто меняется настроение', 14], ['Волнуюсь перед разговором', 15],
    ['Какие задачи на работе мне интересны?', 16], ['Что для меня важнее в карьере?', 17],
    ['Как вернуть интерес к работе?', 18], ['Сомневаюсь в выборе', 19],
    ['Близко принимаю чужие переживания', 20], ['Трудно отказать коллеге', 21],
    ['Сложно переключаться между делами', 27],
  ];
  const catalog = themes.flatMap(t => t.ids.map(id => ({ id })));
  assert.deepEqual(new Set(examples.map(([, id]) => id)), new Set(catalog.map(t => t.id)));
  for (const [note, expected] of examples) {
    const context = situation(hintFor(note), 0, note);
    const { ranked, history } = selection(themes[context.topic], [-1,-1,-1,-1,-1], catalog);
    assert.equal(recommend(ranked, history, context.test)?.id, expected, note);
  }
});

test('пропуски и ничья без подходящей подсказки оставляют выбор открытым', () => {
  const theme = themes[1];
  const catalog = theme.ids.map(id => ({ id }));
  for (const first of [-1, 0]) {
    const { ranked, history } = selection(theme, [first,-1,-1,-1,-1], catalog);
    assert.equal(recommend(ranked, history, 6), undefined);
    assert.equal(recommend(ranked, history, 11).id, 11);
  }
  const { ranked, history } = selection(theme, [2,-1,-1,-1,-1], catalog);
  assert.equal(recommend(ranked, history, 11).id, 2);
});

test('все 1620 путей с пятью ответами дают рекомендацию по явной цели, пропуски тоже допустимы', () => {
  const catalog = themes.flatMap(t => t.ids.map(id => ({ id })));
  let count = 0;
  for (const theme of themes) {
    for (let n = 0; n < 81; n++) {
      const first = [1,3,9,27].map(step => Math.trunc(n / step) % 3);
      for (const id of theme.ids) {
        const { ranked, history } = selection(theme, [...first,id], catalog);
        assert.equal(recommend(ranked, history, theme.ids[0]).id, id);
        count++;
      }
    }
    const { ranked, history } = selection(theme, [-1,-1,-1,-1,-1], catalog);
    assert.equal(recommend(ranked, history, theme.ids[2]).id, theme.ids[2]);
  }
  assert.equal(count, 1620);
});

test('ответ запрашивается явно, после разрыва связи та же запись не отправляется повторно', async () => {
  const body = recordBody({ today:'2026-12-29', note:' Мои слова ', analyze:true,
    focus:{ test_id:3, question:'Что я заметил?', guide_key:'abc' } });
  let calls = 0;
  const entry = { id:5, date:body.date, event:body.text, journey:body.focus };
  const api = async (path, req) => {
    if (!req) return { entries:calls ? [entry] : [] };
    assert.equal(req.body.analyze, true);
    calls++;
    return { entry, analysis_started:true };
  };
  let started = 0;
  for (let i=0; i<2; i++) assert.equal((await saveRecord(api, body, () => started++)).id, 5);
  assert.equal(started, 1);
  assert.equal(calls, 1);
});

test('для знакомства берём слова из Зеркала и показываем уточнение полностью', async () => {
  const { firstInsight } = await import('../src/features/quest/route.js');
  const entry = { portrait_match_score:40, portrait_match_explanation:
    'Можно пройти ещё тест.\n## Зеркало\n**Разговор ещё занимает твои мысли.**\n\nЕсть другая мысль.\n## Мои предположения\nПока рано.' };
  assert.equal(firstInsight(entry), 'Разговор ещё занимает твои мысли.');
  assert.equal(firstInsight({ ...entry, portrait_match_score:-1 }), '');
  assert.equal(firstInsight({ ...entry, portrait_match_explanation:'Уточни, пожалуйста.' }), '');
});
