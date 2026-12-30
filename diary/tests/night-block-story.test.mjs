import test from 'node:test';
import assert from 'node:assert/strict';
import { lineActions, linePrompt, lineQuestions, selectLineAnswer } from '../src/features/path/night/lineStory.js';
import { nightStory } from '../src/features/path/night/story.js';

const answerAll = (...choices) => choices.reduce(
  (answers, choice, index) => selectLineAnswer(answers, index, choice, 'Свой ответ.'), []);

test('четыре линии дают четыре выбранные фразы без очков и заголовков', () => {
  const answers = answerAll(0, 0, 0, 2);
  assert.equal(lineQuestions, 4);
  assert.equal(nightStory(answers), [
    'Сегодня думаю о работе.', 'Мне тревожно.', 'Сейчас хочется тишины.', 'Решение приму завтра.',
  ].join('\n'));
  assert.equal(linePrompt(2, answerAll(1, 1)).choices[0][0], 'Общения');
  assert.equal(linePrompt(2, answerAll(1, 2)).choices[1][0], 'Прогулки');
  assert.equal(linePrompt(3, answerAll(1, 2, 1)).choices[0][0], 'Ответ');
  assert.equal(linePrompt(3, answerAll(2, 1, 0)).choices[0][0], 'Звонок');
  assert.equal(linePrompt(3, answerAll(-1, -1, -1)).choices[0][0], 'Дела');
});

test('все ветки дают три коротких ответа и возможность написать свою фразу', () => {
  const actions = new Set();
  function visit(answers) {
    const index = answers.length;
    if (index === lineQuestions) return 1;
    const { title, choices } = linePrompt(index, answers);
    assert.ok(title.endsWith('?'));
    assert.equal(choices.length, 3);
    assert.equal(new Set(choices.map(([label]) => label)).size, 3);
    const own = 'Моя фраза ' + index + '!\nПродолжение.';
    const custom = selectLineAnswer(answers, index, -1, ' ' + own + '  ');
    assert.deepEqual(custom[index], { choice:-1, text:own });
    let paths = visit(custom);
    choices.forEach(([label, text, art], choice) => {
      assert.ok(label.length > 0 && label.length <= 8);
      assert.ok(art && text);
      const next = selectLineAnswer(answers, index, choice);
      assert.deepEqual(next[index], { choice, text });
      if (index === lineQuestions - 1) actions.add(text);
      paths += visit(next);
    });
    return paths;
  }
  assert.equal(visit([]), 256);
  assert.equal(actions.size, lineActions.length);
  assert.deepEqual(actions, new Set(lineActions));
});

test('при правке повторно находим прежнюю фразу или оставляем её как свою', () => {
  const original = answerAll(0, 1, 2, 2);
  const changed = selectLineAnswer(original, 0, 1);
  assert.deepEqual(changed[3], { choice:1, text:'Решение приму завтра.' });
  assert.equal(original[3].choice, 2);
  const changedAgain = selectLineAnswer(changed, 1, 0);
  assert.deepEqual(changedAgain[2], { choice:-1, text:'Хочется прогуляться.' });
  assert.deepEqual(changedAgain[3], changed[3]);
  const own = selectLineAnswer(changedAgain, 3, -1, 'К делам вернусь завтра.');
  assert.deepEqual(selectLineAnswer(own, 0, -1, 'Мой день.')[3], own[3]);
});

test('пустой ответ, неверная кнопка и пропуск линии не меняют черновик', () => {
  const prev = answerAll(2);
  for (const [index, choice] of [[-1, 0], [1, -1], [1, -2], [1, 3], [1, 1.5], [2, 0]]) {
    assert.equal(selectLineAnswer(prev, index, choice, '  '), prev);
  }
  const full = answerAll(0, 2, 1, 0);
  assert.equal(selectLineAnswer(full, 4, 1), full);
});
