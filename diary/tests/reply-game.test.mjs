import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatResultText, remarkDiaryReply } from '../src/components/resultFormatting.js';
import {
  earlierRounds, POLL_TIMEOUT, readPlay, readWaiting, replyVersion, storePlay, trackWaiting,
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

test('Для игры берутся до трёх предыдущих разборов, без уточнений и записей в обработке', () => {
  const records = [-1, null, 33, 100, 0, 60, 75, 120].map((score, i) => ({
    id: i + 1, portrait_match_score: score, event: 'Текст', date: i === 6 ? '2026-12-23' : '2026-12-22',
  }));
  assert.deepEqual(earlierRounds(records, { date: '2026-12-23' }).map(e => e.id), [6, 5, 4]);
  assert.deepEqual(earlierRounds(records, { date: '2026-12-22' }), []);
});

test('Прогноз и номера карточек разделены по владельцам, текст ответа не копируется', t => {
  const storage = new Map();
  globalThis.localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  t.after(() => { delete globalThis.localStorage; });
  const reply = 'Моя запись';
  const play = { guess: 0, saved: [0, 2], version: replyVersion(reply) };
  assert.notEqual(play.version, replyVersion('Мой ответ'));
  assert.ok(storePlay(1, 42, { ...play, text: reply }));
  assert.deepEqual(readPlay(1, 42), play);
  assert.equal(readPlay(2, 42).guess, null);
  assert.deepEqual(readPlay(1, 43).saved, []);
  assert.ok(![...storage.values()].join('').includes(reply));
  storePlay(1, 42, null);
  assert.equal(storage.size, 0);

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

test('Без доступа к хранилищу разбор и игра остаются доступны', () => {
  assert.deepEqual(readWaiting(2), {});
  assert.equal(readPlay(1, 42).guess, null);
  assert.equal(storePlay(1, 42, { guess: 10, saved: [] }), false);
  assert.doesNotThrow(() => trackWaiting(1, 42, Date.now()));
});
