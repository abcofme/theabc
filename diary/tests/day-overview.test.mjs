import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOverview, daySections, matchesDayRow } from '../src/features/diary/dayOverview.js';
import { attemptText } from '../src/features/diary/standAttempts.js';

const day = '2026-12-30';
const entry = { id: 8, date: day, event: 'Мы обсудили\nпланы.' };

test('карта пустого дня не содержит событий соседних дат, итогов и подсказок', () => {
  const prior = { ...entry, date: '2026-12-29',
    journey: { step: 'Задать вопрос', outcome: 'Стало легче', finished_on: day, priority: { value: 'Свобода' } } };
  const later = { ...entry, date: '2026-12-31' };
  const empty = { rows: [], topics: [], priorities: [], steps: [] };
  assert.deepEqual(dayOverview([], day), empty);
  assert.deepEqual(dayOverview([prior, null, later], day), empty);
});

test('идентификатор определяет порядок, старый формат записи и переносы строк сохраняются', () => {
  const early = Object.freeze({ ...entry, version: '2026-12-31',
    reaction: 'Было легко', addition: 'Ещё один\nабзац.\n\nИ второй.', journey: { note: 'Получилось!' } });
  const late = Object.freeze({ id: 11, date: day, version: '2026-12-30', event: '☀️' });
  const list = Object.freeze([late, early]);
  const { rows } = dayOverview(list, day);
  assert.deepEqual(rows.map(row => row.id), [8, 11]);
  assert.equal(rows[0].entry, early);
  assert.equal(rows[0].event, entry.event);
  assert.equal(rows[0].reaction, early.reaction);
  assert.equal(rows[0].addition, early.addition);
  assert.equal(rows[0].note, early.journey.note);
  assert.deepEqual(rows[1], { id: 11, entry: late, event: '☀️', reaction: '', addition: '', note: '',
    topics: [], priority: '', steps: [] });
});

test('темы основаны на словах записи, реакции и заметок, включая короткие ответы', () => {
  const single = { ...entry, event: 'Сон', reaction: 'Устал.', addition: 'Решение принято.',
    journey: { note: 'Прогулка', question: 'Работа?', dialogue: 'Семья?', test_id: 20,
      check: 'Отдых?', wish: 'Помощь', energy: 'Нет сил' },
    portrait_match_explanation: 'Обсуждение просьбы.', portrait_match_score: 72,
    suggestion: { step: 'Написать другу в чат' } };
  const { rows, steps, topics } = dayOverview([single], day);
  assert.deepEqual(topics.map(t => t.label), ['Прогулка', 'Сон', 'Выбор', 'Усталость']);
  assert.deepEqual(steps, []);
  for (const word of ['семья', 'работа', 'помощь', 'отдых', 'просьбы', '72', 'чат', 'нет сил']) {
    assert.equal(matchesDayRow(rows[0], word), false);
  }
});

test('явная тема идёт первой, повторы тем и приоритетов объединены без потери ссылок', () => {
  const first = { ...entry, event: 'Дедлайн. Коллега попросил о помощи.',
    journey: { priority: { topic: 'работа', value: 'Учёба' } } };
  const second = { ...entry, id: 10, event: 'В офисе коллеги.', journey: { priority: { topic: 'Общее дело', value: ' учеба. ' } } };
  const third = { ...entry, id: 12, event: 'OK', journey: { priority: { topic: 'Личное', value: 'Время' } } };
  const fourth = { ...entry, id: 13, event: '☀️', journey: { priority: { topic: 'Старая тема', value: '' } } };
  const { rows, topics, priorities } = dayOverview([third, second, first, fourth], day);
  assert.deepEqual(rows[0].topics, ['работа', 'Просьба', 'Помощь']);
  assert.deepEqual(rows[1].topics, ['Общее дело', 'Работа']);
  assert.deepEqual(rows[2].topics, ['Личное']);
  assert.deepEqual(rows[3].topics, []);
  assert.deepEqual(topics[0], { label: 'работа', entryIds: [8, 10] });
  assert.equal(topics.length, 5);
  assert.deepEqual(priorities, [{ label: 'Учёба', entryIds: [8, 10] }, { label: 'Время', entryIds: [12] }]);
});

test('личные дополнения, прошлые попытки и принятый шаг не подменяют друг друга', () => {
  const step = 'Отложить рабочую переписку до утра';
  const lines = ['Сегодня ясно.', attemptText(step, 'Без перемен'), 'Завтра выходной.', attemptText(step, 'Стало легче')];
  const saved = { ...entry, event: 'Утро.', addition: lines.join('\n\n'), journey: { step, outcome: 'Стало легче' } };
  const planned = { ...entry, id: 12, journey: { step: 'Уточнить время', attempted: false } };
  const { rows, steps } = dayOverview([planned, saved], day);
  assert.equal(rows[0].addition, 'Сегодня ясно.\n\nЗавтра выходной.');
  assert.deepEqual(rows[0].topics, ['Отдых']);
  assert.deepEqual(steps, [{ entryId: 8, step, outcome: 'Без перемен' },
    { entryId: 8, step, outcome: 'Стало легче' }, { entryId: 12, step: 'Уточнить время', outcome: '' }]);
  assert.equal(matchesDayRow(rows[0], 'после попытки'), false);
  assert.equal(matchesDayRow(rows[0], 'стало легче'), true);
});

test('служебный отказ и чувствительные записи сохраняются в хронологии вне автоматических выводов', () => {
  const details = { step: 'Обсудить ситуацию', outcome: 'Стало легче', priority: { topic: 'Работа', value: 'Сроки' } };
  const hidden = { ...entry, portrait_match_score: -1, journey: details };
  const pending = { ...entry, id: 9, addition: 'Не хочу жить.', journey: details };
  const { rows, topics, priorities, steps } = dayOverview([hidden, pending], day);
  assert.deepEqual(rows.map(row => row.entry), [hidden, pending]);
  assert.deepEqual([topics, priorities, steps], [[], [], []]);
});

test('поиск понимает ё, произвольные пробелы и переносы, не меняет исходный текст', () => {
  const { rows: [row] } = dayOverview([{ ...entry, reaction: 'ВСЁ хорошо.',
    journey: { note: 'Обещали позвонить.', priority: { topic: 'Личное', value: 'Спокойствие' } } }], day);
  for (const query of ['  обсудили    планы ', 'все ХОРОШО', 'позвонить', 'спокойствие', 'ЛИЧНОЕ', '   ']) {
    assert.equal(matchesDayRow(row, query), true);
  }
  assert.equal(matchesDayRow(row, 'не было'), false);
  assert.equal(row.reaction, 'ВСЁ хорошо.');
});

test('записи с несколькими темами показаны один раз рядом с общей темой, без потери записей без темы', () => {
  const overview=dayOverview([
    {date:day,id:5,event:'Устал на работе'},
    {date:day,id:1,event:'На работе мне помогли'},
    {date:day,id:2,event:'Увидел радугу'},
    {date:day,id:3,event:'Удалось помочь другу'},
    {date:day,id:4,event:'Вечером обсуждали работу'},
  ],day);
  const groups=daySections(overview);
  assert.deepEqual(groups.map(({topic,items})=>[topic,items.map(row=>row.id)]),
    [['Работа',[1,4,5]],['',[2]],['Помощь',[3]]]);
  assert.deepEqual(daySections(dayOverview([],day)),[]);
});

test('разговор с мамой не считается рабочим созвоном', () => {
  const overview=dayOverview([
    {date:day,id:1,event:'На работе созвон с коллегой'},
    {date:day,id:2,event:'Созвонились с мамой'},
  ],day);
  assert.ok(!overview.rows[1].topics.includes('Работа'));
  assert.ok(overview.rows[1].topics.includes('Семья'));
});

test('главный момент закрепляется первым вместе с темой без дубликатов и перестановки записей в дневнике', () => {
  const overview=dayOverview([
    {date:day,id:1,event:'Сон'},
    {date:day,id:2,event:'На работе'},
    {date:day,id:3,event:'Увидел радугу'},
    {date:day,id:4,event:'В офисе обсуждали работу'},
  ],day);
  const ids = favorite => daySections(overview, favorite).map(({items})=>items.map(row=>row.id));
  assert.deepEqual(ids(4), [[4,2],[1],[3]]);
  assert.deepEqual(ids(3), [[3],[1],[2,4]]);
  assert.deepEqual(ids(99), [[1],[2,4],[3]]);
  assert.deepEqual(ids(null), [[1],[2,4],[3]]);
  assert.deepEqual(overview.rows.map(row=>row.id), [1,2,3,4]);
});

test('место созвона в обзоре зависит от контекста', () => {
  const overview=dayOverview([
    {date:day,id:1,event:'На работе созвон с коллегой'},
    {date:day,id:2,event:'Созвонились с мамой'},
    {date:day,id:3,event:'Запланировали созвон'},
  ],day);
  assert.deepEqual(daySections(overview).map(group=>group.topic), ['Работа','Семья','Разговор']);
});

test('игра раскладывает только записи выбранного дня, оставляет новые записи и закрепление', () => {
  const data = dayOverview([entry, {...entry,id:9}, {...entry,id:10}, {...entry,id:11}, {...entry,id:12,date:'2026-12-29'}], day);
  const automatic = daySections(data, 10);
  const groups = new Map([[8,'Запомнить'],[9,'На завтра'],[10,'Запомнить'],[12,'Отпустить']]);
  const sorted = daySections(data, 10, groups);
  assert.deepEqual(sorted.map(s => [s.topic, ...s.items.map(r => r.id)]), [
    ['Запомнить',10,8], ['На завтра',9], ['Ещё разобрать',11],
  ]);
  assert.deepEqual(data.rows.map(row => row.id), [8,9,10,11]);
  assert.deepEqual(daySections(data,10,new Map()), automatic);
  assert.deepEqual(daySections(data,10,new Map([[12,'Запомнить']])), automatic);
});
