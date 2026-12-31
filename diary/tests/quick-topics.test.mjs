import test from 'node:test';
import assert from 'node:assert/strict';
import { subjects } from '../src/features/diary/picker.js';
import { quickTopics, saveTopicNote, topicTest } from '../src/features/diary/quickTopics.js';

test('Четыре темы по пять ситуаций однозначно покрывают все двадцать тестов', () => {
  assert.deepEqual(quickTopics.map(group => group.title), ['О себе', 'Отношения', 'Стресс и силы', 'Работа']);
  const ids = [], notes = new Set();
  for (const { options } of quickTopics) {
    assert.equal(options.length, 5);
    assert.equal(new Set(options.map(item => item.label)).size, 5);
    for (const option of options) {
      const target = topicTest(option);
      assert.deepEqual(target, { tab: 'tests', testId: option.testId, resume: true });
      ids.push(target.testId);
      assert.ok(option.label && option.text.endsWith(option.label + '.'));
      assert.ok(option.text.length > option.label.length + 10);
      notes.add(option.text);
    }
  }
  assert.deepEqual(ids.sort((a, b) => a - b), Object.keys(subjects).map(Number));
  assert.equal(notes.size, 20);
});

test('Выбор о стрессе открывает копинг, даже когда результат уже есть', () => {
  const stress = quickTopics[2].options.find(({ label }) => label === 'Всё идёт не по плану');
  assert.equal(topicTest(stress).testId, 5);
  assert.equal(topicTest(stress).restarted, undefined);
});

test('Сделать запись сохраняет оба ответа без чата, запуска анализа и привязки к непройденному тесту', async () => {
  const option = quickTopics[1].options.find(({ testId }) => testId === 11);
  const runId = crypto.randomUUID();
  const day = '2026-12-31';
  const bodies = [];
  const save = async (url, { method, body }) => {
    assert.equal(url, '/api/diary');
    assert.equal(method, 'POST');
    bodies.push(JSON.parse(JSON.stringify(body)));
    if (bodies.length === 1) throw Error('Связь прервалась');
    return { entry: { id: 8, event: body.text } };
  };
  await assert.rejects(saveTopicNote(save, day, option, runId), /Связь/);
  const entry = await saveTopicNote(save, day, option, runId);
  assert.equal(entry.event, 'Думаю о том, как складываются мои отношения с людьми. Хочу научиться слушать.');
  assert.deepEqual(bodies[0], bodies[1]);
  assert.deepEqual(bodies[1], { date: day, text: option.text, timezone: bodies[0].timezone, analyze: false, guide_run: runId });
});
