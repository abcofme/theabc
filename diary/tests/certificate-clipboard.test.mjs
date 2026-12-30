import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCertificate } from '../src/features/billing/certificateClipboard.js';

const image = {
  file: new Blob(['certificate'], { type: 'image/png' }),
  link: 'https://example.org/gift/ABCDE-FGHIJ-KLMNO-PQRSA',
  days: 180,
};

function install(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  }
}

test('В буфер за одно нажатие попадают PNG, подпись со ссылкой и их общая HTML-версия', async t => {
  let items;
  class ClipboardItem {
    constructor(data) { this.data = data; }
  }
  class FileReader {
    readAsDataURL() {
      this.result = 'data:image/png;base64,ZW1vamk=';
      queueMicrotask(() => this.onload());
    }
  }
  install(t, {
    navigator: { clipboard: { write: async value => { items = value; } } },
    window: { ClipboardItem }, ClipboardItem, FileReader,
    document: { createElement: tag => ({
      get outerHTML() { return [tag, this.src, this.textContent, this.href].join(' '); },
    }) },
  });
  const result = copyCertificate(image);
  assert.equal(items.length, 1, 'Запись должна начаться до первого await в обработчике нажатия');
  assert.equal(await result, 'all');
  const data = items[0].data;
  assert.equal(data['image/png'], image.file);
  const html = await (await data['text/html']).text();
  const plain = await data['text/plain'].text();
  assert.ok(html.includes('data:image/png;base64,'));
  for (const value of [html, plain]) {
    assert.ok(value.includes('180 дней'));
    assert.ok(value.includes(image.link));
  }
});

test('Когда изображения не поддерживаются, сохраняется подпись с адресом активации', async t => {
  let text;
  install(t, { navigator: { clipboard: { writeText: async value => { text = value; } } } });
  assert.equal(await copyCertificate(image), 'text');
  assert.ok(text.includes('180 дней'));
  assert.ok(text.endsWith(image.link));
});
