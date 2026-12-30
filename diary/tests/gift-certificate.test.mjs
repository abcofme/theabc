import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { certificateFor } from '../src/features/billing/certificateDesigns.js';

test('Четыре образца без кода активации показывают разные зимние сюжеты и сроки', () => {
  const designs = [30, 90, 180, 360].map(previewDays => certificateFor({ previewDays }));
  assert.deepEqual(designs.map(d => d.term), ['на месяц', 'на 3 месяца', 'на полгода', 'на год']);
  assert.equal(new Set(designs.map(d => d.scene)).size, 4);
  for (const design of designs) {
    assert.equal(design.link, null);
    assert.ok(existsSync(new URL(design.scene)));
  }
});

test('Сертификат всегда соответствует оплаченному подарку, даже при смене выбранного срока', () => {
  const gift = { days: 180, link: 'https://t.me/example?startapp=gift_' + 'a'.repeat(32), claimed_at: null };
  const cert = certificateFor({ gift, previewDays: 30 });
  assert.equal(cert.days, 180);
  assert.equal(cert.link, gift.link);
  assert.equal(cert.scene, certificateFor({ previewDays: 180 }).scene);
});

test('Принятый подарок, отсутствие ссылки или неизвестный срок не дают активный сертификат', () => {
  const gift = { days: 30, link: 'https://t.me/example?startapp=gift_' + 'b'.repeat(32) };
  for (const data of [{ claimed_at: '2026-12-28T15:00:00Z' }, {link: null}, {days: 365}]) {
    assert.equal(certificateFor({ gift: { ...gift, ...data }, previewDays: 30 }), null);
  }
  assert.equal(certificateFor({ previewDays: 365 }), null);
});
