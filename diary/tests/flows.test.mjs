import test from 'node:test';
import assert from 'node:assert/strict';
import { entryExamples, entryPlaceholder, readExampleIndex, rememberNextExample } from '../src/features/diary/entryExamples.js';
import { entryDraftKey, readDraft, saveDraft, clearDraft, readTextDraft, saveTextDraft } from '../src/features/diary/drafts.js';
import { clearTestProgress, discardLegacyTestProgress, nextTestStep, readTestProgress, resumeTestProgress, swipeOptions, saveTestProgress } from '../src/features/tests/testProgress.js';
import { parseScales, scaleValue } from '../src/features/profile/portraitScales.js';
import { analysisLock, analysisState, newestEntryFirst, replaceDiaryDays, streakProgress } from '../src/features/diary/utils.js';
import { formatResultText, remarkResultLabels } from '../src/components/resultFormatting.js';
import { availableLeaves, leavesForAnswers } from '../src/features/bonuses/testRewards.js';

class MemoryStorage {
  entries = new Map();
  get length() { return this.entries.size; }
  key(index) { return [...this.entries.keys()][index] ?? null; }
  getItem(key) { return this.entries.get(key) ?? null; }
  setItem(key, value) { this.entries.set(key, value); }
  removeItem(key) { this.entries.delete(key); }
}
const storage = new MemoryStorage();
globalThis.localStorage = storage;
globalThis.window = { dispatchEvent() {} };

test('Прогресс серии показывает ближайший неполученный бонус, в том числе после пропуска', () => {
  const first = { streak_days: 3, amount: 3, done: false };
  const week = { streak_days: 7, amount: 8, done: false };
  const bonuses = [{ kind: 'diary_answer' }, week, first];
  assert.equal(streakProgress(0, []).hint, '');
  assert.deepEqual(streakProgress(0, bonuses), { rewards: [first, week], next: first, hint: 'За 3 дня подряд' });
  assert.equal(streakProgress(2, bonuses).hint, 'До бонуса ещё 1 день');
  assert.equal(streakProgress(3, bonuses).hint, 'Бонус за новую запись');
  first.done = true;
  assert.equal(streakProgress(3, bonuses).next.amount, 8);
  assert.equal(streakProgress(0, bonuses).hint, 'За 7 дней подряд');
  week.done = true;
  assert.equal(streakProgress(8, bonuses).hint, 'Все бонусы получены');
  assert.equal(streakProgress(1, bonuses).next, undefined);
});

test('Бонус за ответы растёт только при полной тройке, остаток в общей сумме учитывается один раз', () => {
  const first = { first_test: true, test_id: 1, amount: 17 };
  const next = { test_id: 2, amount: 7, question_count: 20, carried_answers: 2, answers_per_leaf: 3 };
  assert.equal(leavesForAnswers(first, 20), 0);
  assert.equal(leavesForAnswers(null, 20), 0);
  assert.deepEqual([0, 1, 2, 3, 4, 20].map(n => leavesForAnswers(next, n)), [0, 1, 1, 1, 2, 7]);
  assert.equal(availableLeaves([first, { ...first, test_id: 2 }]), null);
  assert.equal(availableLeaves([next, { ...next, test_id: 3 }, { ...next, test_id: 4 }, { amount: 17 }]), 37);
  assert.equal(availableLeaves([{ amount: 17 }, { amount: 33 }]), 50);
  assert.equal(availableLeaves([]), 0);
});

test('Подсказка в одном поле объединяет событие и реакцию без повторов до конца списка', () => {
  globalThis.sessionStorage = new MemoryStorage();
  const first = readExampleIndex();
  const events = new Set();
  const reactions = new Set();
  for (let i = 0; i < entryExamples.length; i++) {
    const index = i === 0 ? first : readExampleIndex();
    const [event, reaction] = entryExamples[index];
    assert.ok(event.trim() && reaction.trim());
    assert.equal(entryPlaceholder(index), `«${event} ${reaction}»`);
    events.add(event);
    reactions.add(reaction);
    rememberNextExample(index);
  }
  assert.equal(events.size, entryExamples.length);
  assert.equal(reactions.size, entryExamples.length);
  assert.equal(readExampleIndex(), first);
});

test('Пример доступен и в браузере с заблокированным хранилищем', () => {
  globalThis.sessionStorage = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  const index = readExampleIndex();
  assert.ok(entryExamples[index]);
  assert.doesNotThrow(() => rememberNextExample(index));
  globalThis.sessionStorage = new MemoryStorage();
});

test('Единая запись восстанавливается, черновики разных дат и пользователей изолированы', () => {
  const draft = 'Важное событие.\nМоя реакция.';
  assert.equal(saveDraft(7, 'new:2026-10-23', draft), true);
  assert.deepEqual(readDraft(7, 'new:2026-10-23'), draft);
  assert.equal(readDraft(8, 'new:2026-10-23'), '');
  assert.equal(readDraft(7, 'new:2026-10-22'), '');
  clearDraft(7, 'new:2026-10-23');
  assert.equal(readDraft(7, 'new:2026-10-23'), '');
});

test('У вопроса свой заголовок, а поле содержит только текст пользователя', () => {
  const focus = { test_id: 6, question: 'Что сегодня забрало больше всего сил?' };
  const key = entryDraftKey('2026-10-25', focus);
  assert.equal(readDraft(7, key, null, focus), '');
  const text = focus.question + '\n\nТак я спрашиваю себя каждый вечер.';
  saveDraft(7, key, text);
  assert.equal(readDraft(7, key, null, focus), text);
  clearDraft(7, key);
});

test('Из старого черновика убирается только подставленный вопрос, остальные строки сохраняются', () => {
  const focus = { test_id: 5, question: 'Какой первый шаг мне помог?' };
  const key = entryDraftKey('2026-10-25', focus);
  const answer = 'Я сделал паузу.\nСтало легче.';
  for (const [text, expected] of [
    [focus.question + '\n\n', ''],
    [focus.question + '\n\n' + answer, answer],
    [focus.question + ' ' + answer, answer],
    ['Мой вопрос\n' + answer, 'Мой вопрос\n' + answer],
  ]) {
    saveTextDraft(7, key, JSON.stringify({ text }));
    assert.equal(readDraft(7, key, null, focus), expected);
  }
  clearDraft(7, key);
});

test('Черновики вопросов изолированы по владельцу, дате и теме и не заменяют обычную запись', () => {
  const day = '2026-10-25';
  const one = { test_id: 6, question: 'Когда я устаю?' };
  const two = { test_id: 6, question: 'Что мне помогает?' };
  const key = entryDraftKey(day, one);
  const text = 'После обеда.';
  saveDraft(7, entryDraftKey(day), 'Моя запись');
  saveDraft(7, key, text);
  assert.equal(readDraft(8, key, null, one), '');
  assert.equal(readDraft(7, entryDraftKey('2026-10-26', one), null, one), '');
  const otherTest = { ...one, test_id: 7 };
  assert.equal(readDraft(7, entryDraftKey(day, otherTest), null, otherTest), '');
  assert.equal(readDraft(7, entryDraftKey(day, two), null, two), '');
  assert.equal(readDraft(7, key, null, one), text);
  clearDraft(7, key);
  assert.equal(readDraft(7, key, null, one), '');
  assert.equal(readDraft(7, entryDraftKey(day)), 'Моя запись');
});

test('Оба поля из прежнего экрана вопроса восстанавливаются в общей форме один раз', () => {
  const focus = { test_id: 6, question: 'Как я отдыхаю?' };
  const key = entryDraftKey('2026-10-26', focus);
  saveTextDraft(7, key, 'Прогулка');
  saveTextDraft(7, key + ':reaction', 'Стало легче');
  const text = 'Событие: Прогулка\n\nРеакция: Стало легче';
  assert.equal(readDraft(7, key, null, focus), text);
  saveDraft(7, key, text + '.');
  assert.equal(readDraft(7, key, null, focus), text + '.');
  assert.equal(readTextDraft(7, key + ':reaction'), '');
  clearDraft(7, key);
  assert.equal(readDraft(7, key, null, focus), '');
});

test('Пустое поле и недоступное хранилище не ломают ввод и не заявляют об успешном сохранении', () => {
  saveDraft(7, 'new:empty', 'Текст');
  saveDraft(7, 'new:empty', '');
  assert.equal(readDraft(7, 'new:empty'), '');
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(saveDraft(7, 'new:blocked', 'Текст'), false);
  assert.deepEqual(readDraft(7, 'new:blocked', { event: 'Сохраненная запись', reaction: 'Реакция' }), 'Событие: Сохраненная запись\n\nРеакция: Реакция');
  assert.doesNotThrow(() => clearDraft(7, 'new:blocked'));
  globalThis.localStorage = storage;
});

test('Черновик дополнения хранится отдельно от записи и стирается пустым текстом', () => {
  saveTextDraft(7, 'addition:41', 'Потом позвонил брат');
  assert.equal(readTextDraft(7, 'addition:41'), 'Потом позвонил брат');
  assert.equal(readDraft(7, 'edit:41', { event: 'С сервера' }), 'С сервера');
  saveTextDraft(7, 'addition:41', '');
  assert.equal(readTextDraft(7, 'addition:41'), '');
});

test('Поврежденный черновик не подменяет сохраненную серверную запись', () => {
  storage.setItem('diary_draft_7_edit:41', '{bad json');
  assert.equal(readDraft(7, 'edit:41', { event: 'С сервера' }), 'С сервера');
  storage.setItem('diary_draft_7_edit:41', JSON.stringify({ event: 42, reaction: null }));
  assert.equal(readDraft(7, 'edit:41', { event: 'С сервера' }), 'С сервера');
});

test('Черновики с двумя полями и старые записи открываются в одном поле без потерь', () => {
  const pair = { event: 'Встреча', reaction: 'Радость' };
  const full = 'Событие: Встреча\n\nРеакция: Радость';
  assert.equal(readDraft(7, 'edit:42', pair), full);
  for (const data of [pair, { ...pair, step: 'reaction' }, { text: full }]) {
    storage.setItem('diary_draft_7_edit:42', JSON.stringify(data));
    assert.equal(readDraft(7, 'edit:42'), full);
  }
  for (const field of ['event', 'reaction']) {
    const partial = { ...pair, [field]: '' };
    storage.setItem('diary_draft_7_edit:42', JSON.stringify(partial));
    assert.equal(readDraft(7, 'edit:42'), partial.event || partial.reaction);
  }
  const text = 'Свободный текст.\n\nЕщё один абзац.';
  assert.equal(saveDraft(7, 'edit:42', text), true);
  assert.equal(readDraft(7, 'edit:42', pair), text);
  assert.equal(readDraft(7, 'edit:43', { event: text, reaction: '' }), text);
});

test('Баннер продолжает начатый тест с первого вопроса без ответа только для его владельца', () => {
  const tests = [{ id: 1, passed: true }, { id: 2 }, { id: 3 }];
  const saved = { answers: [11, 22], index: 2, total: 20 };
  saveTestProgress(41, 1, saved);
  saveTestProgress(41, 3, saved);
  assert.deepEqual(nextTestStep(41, tests), {
    test: tests[2], progress: { question: 3, total: 20, pending: false },
  });
  assert.deepEqual(nextTestStep(42, tests), { test: tests[1], progress: null });
  clearTestProgress(41, 3);
  assert.deepEqual(nextTestStep(41, tests), { test: tests[1], progress: null });
  assert.equal(nextTestStep(41, [tests[0]]).test, undefined);
  clearTestProgress(41, 1);
});

test('Баннер отличает последний вопрос от сохранённой отправки результата', () => {
  const tests = [{ id: 4 }];
  saveTestProgress(41, 4, { answers: [11], index: 1, total: 2 });
  assert.deepEqual(nextTestStep(41, tests).progress, { question: 2, total: 2, pending: false });
  saveTestProgress(41, 4, { answers: [11, 22], index: 1, total: 2 });
  assert.deepEqual(nextTestStep(41, tests).progress, { question: 2, total: 2, pending: true });
  clearTestProgress(41, 4);
});

test('После неудачной отправки результата восстанавливается полный набор ответов для повтора без добавления последнего', () => {
  const completed = { answers: [11, 22, 33], index: 2, total: 3 };
  saveTestProgress(7, 5, completed);
  const restored = resumeTestProgress(readTestProgress(7, 5), 3);
  assert.deepEqual(restored, { answers: [11, 22, 33], index: 2, pending: true });
  // Повторная попытка получает тот же набор, а не [11,22,33,33].
  assert.deepEqual(resumeTestProgress(readTestProgress(7, 5), 3).answers, completed.answers);
  clearTestProgress(7, 5);
  assert.deepEqual(readTestProgress(7, 5).answers, []);
});

test('Обычное продолжение и изменение длины теста не пропускают вопросы', () => {
  assert.deepEqual(resumeTestProgress({ answers: [11, 22], index: 2, total: 40 }, 40), { answers: [11, 22], index: 2, pending: false });
  assert.deepEqual(resumeTestProgress({ answers: [11, 22, 33], index: 3, total: 40 }, 2), { answers: [11], index: 1, pending: false });
  assert.deepEqual(resumeTestProgress({ answers: [11], index: 20, total: 40 }, 40), { answers: [11], index: 1, pending: false });
  assert.deepEqual(resumeTestProgress({ answers: [], index: 0, total: 0 }, 0), { answers: [], index: 0, pending: false });
});

test('Поврежденный прогресс теста безопасно сбрасывается', () => {
  storage.setItem('test_progress_7_9', 'broken');
  assert.deepEqual(readTestProgress(7, 9), { answers: [], index: 0, total: null });
  storage.setItem('test_progress_7_9', JSON.stringify({ index: -1, answers: 'wrong' }));
  assert.deepEqual(readTestProgress(7, 9), { answers: [], index: 0, total: null });
});

test('Ответы из другой учётной записи и старый черновик без владельца не восстанавливаются', () => {
  const progress = { answers: [10], index: 1, total: 3 };
  storage.setItem('test_progress_19', JSON.stringify(progress));
  saveTestProgress(7, 19, progress);
  assert.deepEqual(readTestProgress(7, 19), progress);
  assert.deepEqual(readTestProgress(8, 19).answers, []);
  assert.deepEqual(readTestProgress(null, 19).answers, []);
  discardLegacyTestProgress();
  assert.equal(storage.getItem('test_progress_19'), null);
  assert.deepEqual(readTestProgress(7, 19), progress);
});

test('Шкалы портрета сохраняют крайние значения и поддерживаемые форматы', () => {
  const scales = [{ left: 'А', right: 'Б', leftValue: 0, rightValue: 100, description: 'Полное пояснение' }];
  for (const data of [scales, { scales }, { data: scales }, { values: scales }]) assert.deepEqual(parseScales(JSON.stringify(data)), scales);
  assert.equal(scaleValue(0), 0);
  assert.equal(scaleValue(100), 100);
  assert.equal(scaleValue(null), 50);
  assert.equal(scaleValue('не число'), 50);
  assert.throws(() => parseScales('Не JSON'));
});

test('Новая запись остается первой после сохранения, повторной загрузки и редактирования старой', () => {
  const entries = [{ id: 31, event: 'Старая' }, { id: 7, event: 'Дополненная старая' }, { id: 42, event: 'Новая' }];
  assert.deepEqual([...entries].sort(newestEntryFirst).map(entry => entry.id), [42, 31, 7]);
  assert.deepEqual([entries[2], entries[1], entries[0]].sort(newestEntryFirst).map(entry => entry.id), [42, 31, 7]);
});

test('Дневник отвечает после первого результата в любой категории и показывает сохранённые ответы', () => {
  const profile = { balance: 16, prices: { diary_answer: 16 }, passed_tests: 0, portrait: null };
  const withoutResults = {
    ...profile,
    categories: [
      { name: 'Темперамент', tests: [{ id: 1, passed: false }] },
      { name: 'Профориентация', has_test_result: false, tests: [{ id: 3, passed: true }] },
      { name: 'Пустая категория', tests: [] },
    ],
  };
  const lock = analysisLock({ ...withoutResults, portrait: { content: 'Сохранённый портрет' } });
  assert.equal(lock.action, 'tests');
  assert.match(lock.text, /любой тест/);
  assert.equal(analysisState({ portrait_match_score: 0 }, false, lock), 'done');
  const ready = {
    ...withoutResults,
    categories: withoutResults.categories.map(category => category.name === 'Профориентация'
      ? { ...category, has_test_result: true }
      : category),
  };
  assert.equal(analysisLock(ready), null);
  assert.equal(analysisLock({ ...ready, balance: 15 }).action, 'billing');
  assert.equal(analysisLock({ ...ready, balance: 0 }).action, 'billing');
  assert.equal(analysisLock({ ...ready, balance: 0, payments_enabled: false }).action, 'bonuses');
  assert.equal(analysisLock({ ...ready, balance: 0, access_level: 'Premium' }), null);
});

test('Сохраненный ответ получает заголовки и списки, текст и JSON шкал не теряются', () => {
  const json = '```json\n[{"description":"Зеркало","leftValue":0,"rightValue":100}]\n```';
  const input = `Зеркало\nТы заметил усталость.\n\n**Мои предположения**\nВозможно, нужна пауза.\n\nМогу предложить попробовать:\n• Сделать паузу\n• Вернуться к разговору\n\n${json}`;
  const result = formatResultText(input);
  assert.match(result, /## Зеркало\n\nТы заметил усталость\./);
  assert.match(result, /## Мои предположения\n\nВозможно, нужна пауза\./);
  assert.match(result, /## Могу предложить попробовать\n\n- Сделать паузу\n- Вернуться к разговору/);
  assert.ok(result.endsWith(json));
  assert.equal(formatResultText('В тексте слово Зеркало остается на месте.'), 'В тексте слово Зеркало остается на месте.');
  assert.equal(formatResultText('```markdown\n## Раздел\n\nТекст\n```'), '## Раздел\n\nТекст');
  assert.equal(formatResultText('````text\n```\nЗеркало\n````'), '````text\n```\nЗеркало\n````');
  assert.equal(formatResultText('# Мой портрет личности\n\n## Черты\n\nТекст', ['Мой портрет личности']), '## Черты\n\nТекст');
  assert.equal(formatResultText('# Личность\n\nТекст', ['Портрет личности']), '# Личность\n\nТекст');
});

test('Отдельная жирная подпись оформляется блоком, внутритекстовые выделения остаются в абзаце', () => {
  const labeled = { type: 'paragraph', children: [{ type: 'strong', children: [{ type: 'text', value: 'Реакция на стресс' }] }, { type: 'text', value: ' — Ты ищешь время обдумать решение.' }] };
  const inline = { type: 'paragraph', children: [{ type: 'text', value: 'Твоя ' }, { type: 'strong', children: [{ type: 'text', value: 'опора' }] }, { type: 'text', value: ' — опыт.' }] };
  remarkResultLabels()({ type: 'root', children: [labeled, inline] });
  assert.deepEqual(labeled.data.hProperties.className, ['result-detail']);
  assert.equal(labeled.children[1].value, 'Ты ищешь время обдумать решение.');
  assert.equal(inline.data, undefined);
  assert.equal(inline.children[2].value, ' — опыт.');
});

test('swipes require an exact pair and preserve actual answer IDs', () => {
  const no = { name: 'Нет', id: 8 }, yes = { name: 'Да', id: 3 };
  assert.deepEqual(swipeOptions({ answers: [no, yes] }), { left: no, right: yes });
  assert.equal(swipeOptions({ answers: [no, yes, { name: 'Иногда', id: 4 }] }), null);
  assert.equal(swipeOptions({ answers: [no, { name: 'Иногда', id: 4 }] }), null);
  assert.equal(swipeOptions({ answers: [] }), null);
});

test('same length questionnaire with different IDs discards old answers', () => {
  const saved = { answers: [8, 3], index: 1, total: 2 };
  const q = [{ answers: [{ id: 8 }] }, { answers: [{ id: 4 }] }];
  assert.deepEqual(resumeTestProgress(saved, 2, q), { answers: [], index: 0, pending: false });
});

test('empty refresh removes deleted entries within the loaded period only', () => {
  const older = { id: 1, date: '2026-10-31' };
  const existing = { 1: older, 2: { id: 2, date: '2026-11-02' } };
  const days = new Set(['2026-11-01', '2026-11-02']);
  assert.deepEqual(replaceDiaryDays(existing, [], days), { 1: older });
  assert.deepEqual(replaceDiaryDays(existing, [{ id: 3, date: '2026-11-01T10:20:00' }], days),
    { 1: older, 3: { id: 3, date: '2026-11-01' } });
});
