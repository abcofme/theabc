import test from 'node:test';
import assert from 'node:assert/strict';
import { additionContext, additionSpace } from '../src/features/diary/addition.js';

test('у дополнения виден исходный текст, включая реакцию старых записей, и все прежние абзацы', () => {
  const entry = Object.freeze({ event: 'Мы поговорили.', reaction: 'Мне стало легче.', addition: 'Позвонили.\n\nЕсть новости.' });
  assert.deepEqual(additionContext(entry), {
    original: 'Мы поговорили.\n\nМне стало легче.',
    previous: 'Позвонили.\n\nЕсть новости.',
  });
  assert.deepEqual(additionContext({ event:'Новая запись.', reaction:'', addition:null }), {
    original:'Новая запись.', previous:'',
  });
});

test('остаток места учитывает размер одного дополнения и общую длину с разделителями', () => {
  assert.equal(additionSpace(null, ' 🌷 '), 11999);
  assert.equal(additionSpace('а'.repeat(23996), 'да'), 0);
  assert.equal(additionSpace('а'.repeat(23996), 'да!'), -1);
  assert.equal(additionSpace('а'.repeat(24000), '🙂'), -1);
});
