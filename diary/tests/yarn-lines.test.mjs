import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMoment } from '../src/features/path/yarn/questions.js';
import { lineStep } from '../src/features/path/yarn/lineSteps.js';
import { diaryText } from '../src/features/path/yarn/diaryText.js';

const read = route => inspectMoment(route, { withoutScores: true });

// Идём по кнопкам в порядке показа, включая дополнительные страницы.
function branches(route) {
  const moment = read(route);
  const { step } = moment;
  const { title, choices, pages } = lineStep(moment);
  assert.match(title, /^[А-ЯЁ][а-яёА-ЯЁ ,-]+\?$/u);
  assert.ok(title.length <= 27, title);
  assert.ok(!step.meter);
  const all = [...step.choices, ...step.more];
  assert.deepEqual(choices.map(c => c.id), all.map(c => c.id));
  assert.deepEqual(pages.flat().sort((a, b) => a - b), all.map((_, i) => i));
  for (const page of pages) {
    assert.ok(page.length === 2 || page.length === 3);
    for (const i of page) {
      const { id, label } = all[i];
      const own = ['event/other', 'thought/own'].includes(step.id + '/' + id);
      assert.deepEqual(choices[i], { id, label: own ? 'Своё' : label, own });
      if (own) assert.ok(pages[0].includes(i));
      const text = choices[i].label;
      assert.match(text, /[а-яё]/iu);
      assert.doesNotMatch(text, /\d|undefined|null/);
      assert.ok(text.length <= (page.length === 3 ? 16 : 34), text);
      for (const word of text.split(' ')) assert.ok(word.length <= (page.length === 3 ? 11 : 16), text);
    }
  }
  return pages.flat().map(i => [...route, choices[i].id]);
}

test('все темы, места и события помещаются на линии, первым идёт знакомый набор тем', () => {
  assert.deepEqual(lineStep(read([])).pages, [[0, 1, 2], [3, 4, 5]]);
  const events = branches([]).flatMap(branches).flatMap(branches);
  for (const route of events) assert.equal(read(route).step.id, 'thought');
});

test('все мысли, уточнения и чувства приводят к выбору желания без шкал', () => {
  // У разных мест и тем встречаются одинаковые события с одним набором мыслей.
  const events = new Map();
  for (const [topic] of branches([])) {
    const [context] = branches([topic]);
    for (const route of branches(context)) events.set(route.at(-1), route);
  }
  for (const event of events.values()) {
    for (const thought of branches(event)) {
      const feelings = read(thought).step.id === 'evidence' ? branches(thought) : [thought];
      for (const route of feelings) {
        assert.equal(read(route).step.id, 'feel');
        for (const feeling of branches(route)) {
          const wishes = read(feeling).step.id === 'sense' ? branches(feeling) : [feeling];
          for (const wish of wishes) {
            assert.equal(read(wish).step.id, 'wish');
            branches(wish);
          }
        }
      }
    }
  }
});

test('кнопки всех желаний и действий завершают маршрут, включая уточнение про сообщение', () => {
  const chat = ['chat', 'pair', 'silent', '0', 'guess', 'hurt'];
  const task = ['task', 'own', 'done', '0', 'proud'];
  assert.notEqual(lineStep(read([...chat, 'clear'])).title, lineStep(read([...task, 'clear'])).title);
  for (const route of [chat, task]) {
    for (const wish of branches(route)) {
      assert.equal(read(wish).step.id, 'action');
      for (const action of branches(wish)) {
        const done = read(action);
        assert.equal(done.step, null);
        assert.equal(lineStep(done), null);
        assert.ok(diaryText(done));
      }
    }
  }
  assert.match(diaryText(read([...chat, 'clear', '1'])), /Моё сообщение дошло\?/);
});

test('свои слова заменяют обе кнопки в записи, а выбор своего проекта не открывает ввод', () => {
  const places = lineStep(read(['task']));
  assert.equal(places.choices.find(c => c.id === 'own').own, false);
  const route = ['task', 'own'];
  for (const id of ['other', 'own']) {
    const { pages, choices } = lineStep(read(route));
    const button = pages[0].map(i => choices[i]).find(c => c.own);
    assert.deepEqual(button, { id, label: 'Своё', own: true });
    route.push(button.id);
  }
  assert.equal(diaryText(read(route), 'Получилось!', 'Закончил рисунок'),
    'Закончил рисунок. Первая мысль — «Получилось!»');
});
