import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatResultText, remarkDiaryReply } from '../src/components/resultFormatting.js';
import {
  POLL_TIMEOUT, readWaiting, trackWaiting, readSceneOrder, rememberScene, sceneFor,
} from '../src/features/diary/replyGame.js';

const render = (text, cards) => renderToStaticMarkup(createElement(ReactMarkdown, {
  remarkPlugins: [remarkGfm, [remarkDiaryReply, { cards }]],
}, formatResultText(text, [], { reply: true })));

test('Карточки сохраняют текст, порядок и разметку прежнего разбора, включая последний абзац «Зеркала»', () => {
  const reply = [
    '## Зеркало', 'Первая **мысль**.', '> Цитата.', 'Связь пока неясна.',
    '## Мои предположения', '- **Вероятная:** нужна пауза.\n- Средняя: не хватило времени.',
    '## Что можно дополнить', 'Уточнение.',
    '## Могу предложить попробовать', '1. **Остановиться**.\n2. Спросить.',
    '## Что проверить после', '*Как прошёл разговор?*', 'Последняя фраза.',
  ].join('\n\n');
  const deck = render(reply, true);
  assert.match(deck, /^<article>\s*<section data-reply-title="">\s*<p class="reply-lead">Связь пока неясна\.<\/p>\s*<\/section>/);
  assert.equal((deck.match(/Связь пока неясна/g) || []).length, 1);
  assert.equal((deck.match(/<section /g) || []).length, 6);
  assert.doesNotMatch(deck, /<details|<summary/);

  for (const source of [reply, 'Зеркало: Вывод.', 'Простой **ответ**.', 'Вступление.\n\nЗеркало\n\nМысль.\n\n### Мои предположения\n\nТекст.']) {
    const old = render(source, false).replace(/<summary>(.*?)<\/summary>/g, '$1')
      .replace(/<\/?(?:details|section)\b[^>]*>/g, '');
    const current = render(source, true).replace(/<section data-reply-title="([^"]*)">/g, '$1')
      .replace(/<\/?(?:article|section)>/g, '');
    assert.equal(current.replace(/\s+/g, ' ').trim(), old.replace(/\s+/g, ' ').trim());
  }
});

function mockStorage(t) {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  t.after(() => { delete globalThis.localStorage; });
  return storage;
}

test('Сцены меняются по кругу на каждом аккаунте независимо от пропусков в ID', t => {
  const storage = mockStorage(t);
  const ids = [5, 800, 35, 40, 1000, 1005];
  const expected = ['sail', 'mill', 'balloon', 'cabin', 'orbit', 'sail'];
  sceneFor(readSceneOrder(1), 42);
  assert.equal(storage.size, 0);
  for (const [i, id] of ids.entries()) {
    assert.equal(sceneFor(rememberScene(1, id), id), expected[i]);
    assert.equal(sceneFor(readSceneOrder(1), id), expected[i]);
    assert.equal(sceneFor(rememberScene(1, 5), 5), 'sail');
  }
  assert.deepEqual(readSceneOrder(1), ids);
  assert.equal(sceneFor(rememberScene(2, 800), 800), 'sail');
  assert.equal(sceneFor(rememberScene(1, 800), 800), 'mill');
  assert.deepEqual(rememberScene(1, 'Текст записи'), ids);
});

test('Сокращение очереди сохраняет сцены недавних записей и порядок следующего круга', t => {
  mockStorage(t);
  const scenes = ['sail', 'mill', 'balloon', 'cabin', 'orbit'];
  for (let id = 1; id <= 207; id++) {
    const ids = rememberScene(1, id);
    assert.ok(ids.length <= 100);
    assert.equal(sceneFor(ids, id), scenes[(id - 1) % scenes.length]);
  }
  assert.equal(sceneFor(rememberScene(1, 199), 199), 'cabin');
  assert.equal(sceneFor(rememberScene(1, 208), 208), 'balloon');
});

test('При запрете записи в хранилище сцены продолжают меняться в открытой вкладке', t => {
  mockStorage(t);
  const first = rememberScene(9, 6);
  globalThis.localStorage.setItem = () => { throw new Error('Storage blocked'); };
  assert.equal(sceneFor(rememberScene(9, 432), 432), 'mill');
  assert.equal(sceneFor(rememberScene(9, 51), 51), 'balloon');
  assert.equal(sceneFor(rememberScene(9, 432), 432), 'mill');
  assert.deepEqual(first, [6]);
  assert.deepEqual(readSceneOrder(9), [6, 432, 51]);
});

test('После возврата опрос продолжается только для своих записей до истечения таймаута', t => {
  const storage = mockStorage(t);
  const start = Date.now();
  trackWaiting(1, 42, start);
  trackWaiting(1, 43, start);
  trackWaiting(1, 42, null);
  assert.deepEqual(readWaiting(1, start + 3000), { 43: start });
  assert.deepEqual(readWaiting(2), {});
  assert.deepEqual(readWaiting(1, start + POLL_TIMEOUT), {});
  assert.deepEqual(readWaiting(1, start - 1), {});
  trackWaiting(1, 43, null);
  assert.equal(storage.size, 0);
});

test('При недоступном хранилище опрос продолжается в открытой вкладке', () => {
  assert.deepEqual(readWaiting(2), {});
  assert.doesNotThrow(() => trackWaiting(1, 42, Date.now()));
});
