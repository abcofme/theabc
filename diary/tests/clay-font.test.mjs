import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../src/assets/clay-font/' + file, import.meta.url));
const sheets = ['glyphs', 'latin', 'symbols', 'extras'].map(name => ({
  name, ...JSON.parse(read(name + '.json')),
}));

test('ClayText covers both Russian cases, printable ASCII and common special characters', () => {
  const russian = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
  const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(i + 33)).join('');
  const special = '«»„“”‘’‹›‐‑–—…·•№₽€£¥¢₴₸₹§©®™°‰±−×÷≠≈≤≥∞√∑π∆↑↓←→↔↗↘✓★♥';
  const chars = sheets.flatMap(({ glyphs }) => Object.keys(glyphs));
  const available = new Set(chars);
  assert.equal(available.size, chars.length, 'Ambiguous character mapping');
  assert.deepEqual([...russian + russian.toLowerCase() + ascii + special].filter(c => !available.has(c)), []);
});

test('Beige and burgundy ClayText sheets fit the shared glyph coordinates', () => {
  const { height } = sheets[0];
  for (const { name, sheet, glyphs } of sheets) {
    for (const suffix of ['', '-burgundy']) {
      const file = name + suffix + '.webp';
      const buffer = read(file);
      // The WebP VP8X header stores width and height minus one as 24-bit values.
      assert.equal(buffer.toString('ascii', 8, 16), 'WEBPVP8X', file);
      assert.deepEqual([buffer.readUIntLE(24, 3) + 1, buffer.readUIntLE(27, 3) + 1], sheet, file);
    }
    for (const [char, [x, y, width]] of Object.entries(glyphs)) {
      assert.ok(x >= 0 && y >= 0 && width > 0 && x + width <= sheet[0] && y + height <= sheet[1], char);
    }
  }
});
