import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatResultText, remarkDiaryReply } from '../src/components/resultFormatting.js';
import {
  POLL_TIMEOUT, readWaiting, trackWaiting,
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

test('После возврата опрос продолжается только для своих записей до истечения таймаута', t => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  t.after(() => { delete globalThis.localStorage; });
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
