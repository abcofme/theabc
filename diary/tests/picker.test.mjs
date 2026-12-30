import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchTests, subjects, themes, totalQuestions } from '../src/features/diary/picker.js';

// Вопросы Русалова лежат отдельно от общего каталога иллюстраций.
const manifest = JSON.parse(readFileSync(new URL('../src/features/tests/questionIllustrations.json', import.meta.url), 'utf8'));
const catalog = [...manifest.map(({ testId: id, testName: name }) => ({ id, name, passed: false })),
  { id: 27, name: 'Опросник структуры темперамента (ОСТ) В.М. Русалова', passed: false }];

function answersFor(theme, id) {
  const history = [];
  for (let i = 0; i < totalQuestions; i++) {
    const { question } = matchTests(theme, history, catalog);
    const index = question.options.findIndex(o => o.ids.includes(id));
    history.push({ question, index });
  }
  return history;
}

test('четыре темы охватывают все тесты, каждый достижим и с сохранённым результатом', () => {
  assert.equal(themes.length, 4);
  assert.equal(catalog.length, 20);
  assert.deepEqual(Object.keys(subjects).map(Number).sort(), catalog.map(t => t.id).sort());
  assert.deepEqual(themes.flatMap(t => t.ids).sort(), catalog.map(t => t.id).sort());
  for (const theme of themes) {
    for (const question of theme.bank) {
      assert.deepEqual(question.options.flatMap(o => o.ids).sort(), [...theme.ids].sort());
    }
    for (const id of theme.ids) {
      const history = answersFor(theme, id);
      const { ranked, unclear } = matchTests(theme, history, catalog.map(t => ({ ...t, passed: t.id === id })));
      assert.equal(ranked[0].id, id);
      assert.equal(ranked[0].test.passed, true);
      assert.ok(!unclear);
    }
    const skipped = matchTests(theme, answersFor(theme, null), catalog);
    assert.ok(skipped.unclear);
    assert.ok(skipped.ranked.every(t => !t.reasons.length && t.weight === 0.2));
  }
});

test('последующие вопросы меняются с первым ответом, возврат воспроизводим', () => {
  for (const theme of themes) {
    const first = theme.bank[0];
    const titles = first.options.map((_, index) => {
      const history = [{ question: first, index }];
      const { question } = matchTests(theme, history, catalog);
      assert.equal(matchTests(theme, history, catalog).question, question);
      return question.title;
    });
    assert.equal(new Set(titles).size, 3);
  }
});

test('все 6144 пути с пропусками завершаются после пяти разных вопросов', () => {
  let count = 0;
  function walk(theme, history) {
    const { question, ranked, unclear } = matchTests(theme, history, catalog);
    if (history.length === 5) {
      count++;
      assert.equal(question, undefined);
      assert.equal(ranked.length, 5);
      assert.ok(Math.abs(ranked.reduce((n, item) => n + item.weight, 0) - 1) < 1e-10);
      if (!unclear) assert.ok(ranked[0].reasons.length);
      const last = history.at(-1);
      const goal = last.question.options[last.index];
      if (goal) {
        assert.equal(unclear, false);
        assert.equal(ranked[0].id, goal.ids[0]);
        assert.equal(ranked[0].test.name, catalog.find(t => t.id === goal.ids[0]).name);
      }
      return;
    }
    assert.ok(!history.some(h => h.question.title === question.title));
    assert.equal(question.options.length, history.length === 4 ? 5 : 3);
    for (let index = -1; index < question.options.length; index++) walk(theme, [...history, { question, index }]);
  }
  for (const theme of themes) walk(theme, []);
  assert.equal(count, 6144);
});

test('отсутствующий в каталоге тест не предлагается', () => {
  const theme = themes[0];
  const history = answersFor(theme, 8);
  const reduced = catalog.filter(t => t.id !== 8);
  const goal = matchTests(theme, history.slice(0, 4), reduced).question;
  assert.ok(goal.options.every(o => !o.ids.includes(8)));
  const result = matchTests(theme, history, reduced);
  assert.ok(!result.ranked.some(t => t.id === 8));
  assert.equal(result.unclear, true);
  assert.deepEqual(matchTests(theme, [], []).ranked, []);
});

test('при противоречии между целью и предыдущими ответами выбор остаётся за человеком', () => {
  const theme = themes[2];
  const history = answersFor(theme, 6);
  const last = history.at(-1);
  last.index = last.question.options.findIndex(o => o.ids.includes(14));
  const { ranked, unclear } = matchTests(theme, history, catalog);
  assert.equal(unclear, false);
  assert.equal(ranked[0].id, 14);
  assert.equal(ranked[1].id, 6);
});
