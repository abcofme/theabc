import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordBody, saveRecord } from '../src/features/quest/record.js';

const today = '2026-12-29';
const question = 'Когда моя помощь отнимает силы?';
const focus = { test_id: 21, question };
const note = 'Работаю допоздна.\nХочу успеть на прогулку.';

test('запись сохраняет исходную мысль и вопрос теста раздельно, без списания за ответ', () => {
  const body = recordBody({ today, focus, note });
  assert.equal(body.text, note);
  assert.equal(body.date, today);
  assert.equal(body.analyze, false);
  assert.deepEqual(body.focus, focus);
  assert.ok(!('dialogue_question' in body));
});

test('без теста в дневник передаётся обычный вопрос', () => {
  const body = recordBody({ today, focus: null, question, note });
  assert.equal(body.dialogue_question, question);
  assert.ok(!('focus' in body));
  assert.equal(body.analyze, false);
});

test('после потери ответа сервера повторная отправка возвращает сохранённую запись', async () => {
  for (const context of [focus, null]) {
    const body = recordBody({ today, note, focus: context, question });
    const journey = context || { dialogue: question };
    const entry = { id: 8, date: today, event: note, journey };
    const entries = [
      { ...entry, id: 1, date: '2026-12-28' },
      { ...entry, id: 2, journey: { dialogue: 'Другой вопрос?' } },
      { ...entry, id: 3, journey: { test_id: 22, question } },
      { ...entry, id: 4, event: 'Другая запись' },
    ];
    let writes = 0;
    const api = async (path, options) => {
      if (!options) return { entries };
      assert.equal(path, '/api/diary');
      assert.deepEqual(options, { method: 'POST', body });
      writes++;
      entries.push(entry);
      throw new Error('Потеря соединения');
    };
    await assert.rejects(saveRecord(api, body), /соединения/);
    assert.deepEqual(await saveRecord(api, body), entry);
    assert.equal(writes, 1);
  }
});
