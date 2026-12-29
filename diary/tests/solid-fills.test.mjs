import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'postcss';

test('Градиенты в интерфейсе допустимы только для свечения за Огоньком', () => {
  const root = new URL('../src/', import.meta.url);
  const glows = new Set([
    'features/diary/diary-streak.css .diary-streak',
    'features/diary/week-progress.css .week-panel',
    'features/diary/week-progress.css .ember-deck .week-question',
  ]);
  const fill = /(?:linear|radial|conic)-gradient\s*\(/i;
  for (const file of readdirSync(root, { recursive: true })) {
    if (!/\.(?:css|[jt]sx?|svg)$/.test(file)) continue;
    const source = readFileSync(new URL(file, root), 'utf8');
    if (!file.endsWith('.css')) {
      assert.doesNotMatch(source, fill, file);
      assert.doesNotMatch(source, /create(?:Radial|Linear|Conic)Gradient\s*\(|<(?:linear|radial)Gradient\b|\bbg-(?:gradient|linear|conic|radial)-/, file);
      continue;
    }
    parse(source).walkDecls(declaration => {
      if (!fill.test(declaration.value)) return;
      const key = file.replaceAll('\\', '/') + ' ' + declaration.parent.selector;
      assert.ok(glows.delete(key), key);
      assert.equal(declaration.prop, 'background', key);
      assert.match(declaration.value, /^radial-gradient\([^()]+, transparent\),\s*var\(--(?:day|card), var\(--color-rose-900\)\)$/, key);
    });
  }
  assert.deepEqual([...glows], [], 'Свечение должно остаться во всех вариантах Огонька');
});
