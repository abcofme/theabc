import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { clearDraft, entryDraftKey, readDraft, readTextDraft, saveDraft, saveTextDraft } from '../src/features/diary/drafts.js';
import { lineActions } from '../src/features/path/night/lineStory.js';
import { markNightDraft, nightForEntry } from '../src/features/path/night/link.js';
import { transferToDiary } from '../src/features/path/yarn/transfer.js';
import { morningReturn, pauseHistory } from '../src/features/path/observations.js';
import { withoutEntry } from '../src/features/quest/stepProgress.js';

const owner = -71;
const day = '2026-12-31';
const next = '2027-01-01';
const key = entryDraftKey(day);
const action = 'Утром начну с прогулки.';
const story = 'Перед сном думаю о работе. До утра отложу переписку. ' + action;
const current = () => readDraft(owner, key);
const marker = () => nightForEntry(owner, day, key, current());
const store = new Map();
globalThis.localStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key),
};
beforeEach(() => store.clear());

function transfer(text = story, chosen = action, note = '') {
  assert.equal(transferToDiary(owner, day, text, note), 'ready');
  assert.equal(markNightDraft(owner, day, text, chosen), true);
}

test('перенос вечера сохраняет предыдущие слова, хранит одну копию текста, привязан к дню, владельцу и редактору', () => {
  const first = 'Написано раньше.';
  const note = 'Из знакомства 🌙';
  saveDraft(owner, key, first);
  transfer(story, action, note);
  transfer(story, action, note);
  const text = [first, note, story].join('\n\n');
  assert.equal(current(), text);
  assert.equal(store.size, 1);
  const raw = readTextDraft(owner, key);
  assert.equal(raw.split(action).length, 2);
  assert.equal(JSON.parse(raw).text, text);
  assert.deepEqual(marker(), { night:true, nightAction:action });
  assert.equal(nightForEntry(-99, day, key, text), null);
  assert.equal(nightForEntry(owner, next, key, text), null);
  assert.equal(nightForEntry(owner, day, 'card:' + day, text), null);
  assert.equal(nightForEntry(owner, day, entryDraftKey(day,{test_id:2,question:'Сон?'}), text), null);
  assert.equal(nightForEntry(owner, day, key, first), null);
});

test('правки до, внутри и после фрагмента и вторая игра сохраняют связь, а замена шага убирает его из истории', () => {
  transfer();
  saveDraft(owner, key, '🌛 На улице снег.\n\n' + current());
  saveDraft(owner, key, current().replace('работе', 'завтрашней встрече'));
  assert.equal(transferToDiary(owner, day, 'Выговорился о дороге.'), 'ready');
  assert.equal(marker().nightAction, action);
  saveDraft(owner, key, current().replace('прогулки', 'мойки посуды'));
  assert.deepEqual(marker(), { night:true, nightAction:'' });
  saveDraft(owner, key, '🌛 На улице снег.\n\nВыговорился о дороге.');
  assert.equal(marker(), null);
});

test('самостоятельный ответ остаётся в тексте записи, отмена и замена всего рассказа не помечают другую запись', () => {
  transfer('Моя личная мысль.', '');
  assert.deepEqual(marker(), { night:true, nightAction:'' });
  saveDraft(owner, key, 'Я запомню этот вечер.');
  assert.equal(marker(), null);
  transfer();
  clearDraft(owner, key);
  saveDraft(owner, key, story);
  assert.equal(marker(), null);
  saveDraft(owner, key, 'Другой текст в новой вкладке.');
  assert.equal(markNightDraft(owner, day, story, action), false);
  assert.equal(current(), 'Другой текст в новой вкладке.');
});

test('перенос поверх старого двухпольного черновика не забирает слова из него как вечерний шаг', () => {
  saveTextDraft(owner, key, JSON.stringify({ event:action, reaction:'Спокойно.' }));
  const previous = current();
  transfer();
  assert.equal(current(), previous + '\n\n' + story);
  saveDraft(owner, key, previous);
  assert.equal(marker(), null);
  transfer();
  transfer('Оставляю дело до утра.', '');
  assert.deepEqual(marker(), { night:true, nightAction:'' });
});

test('после сохранения ночи утро связано с ней, удаление ночи не меняет чужой шаг и утренний текст', () => {
  transfer();
  const task = { day, action:'Прочитать письмо', entryId:2 };
  const previous = { morning:'Солнечное утро.', pauseAction:task.action, pauseEntryId:2, unloaded:true, concern:2 };
  const log = { [day]: { ...previous, ...marker(), nightEntryId:5 } };
  clearDraft(owner, key);
  assert.equal(morningReturn(log, next, task, [], 13), 'Вчера перед сном · ' + action);
  assert.deepEqual(pauseHistory(log, next), [
    { day, evening:{ day, action } },
    { day, pause:task.action },
    { day, evening:null, morning:previous.morning },
  ]);
  assert.deepEqual(withoutEntry({task, log}, 5), { log:{[day]:previous} });
});

test('замена с совпадающей первой буквой отвязывает игру, а вставка слов вокруг всего рассказа нет', () => {
  transfer();
  saveDraft(owner, key, 'Привет!\n' + current() + '\nПосмотрим, что получится.');
  assert.equal(marker().nightAction, action);
  saveDraft(owner, key, 'Привет!\nПойду домой.\nПосмотрим, что получится.');
  assert.equal(marker(), null);
});

test('неверная метка и отказ хранилища не портят текст', t => {
  saveTextDraft(owner, key, JSON.stringify({ text:story, night:{from:-1,to:story.length} }));
  assert.equal(marker(), null);
  t.mock.method(localStorage, 'setItem', () => { throw Error('quota'); });
  assert.equal(markNightDraft(owner, day, story, action), false);
  assert.equal(current(), story);
  assert.equal(marker(), null);
});

test('четвёртая линия передаёт на утро только выбранную готовую фразу',()=>{
  for(const sentence of lineActions) {
    clearDraft(owner,key);
    transfer('Думаю о близких.\n'+sentence, sentence);
    assert.deepEqual(marker(),{night:true,nightAction:sentence});
  }
  clearDraft(owner,key);
  transfer('Записано своими словами.', 'Записано своими словами.');
  assert.deepEqual(marker(),{night:true,nightAction:''});
});
