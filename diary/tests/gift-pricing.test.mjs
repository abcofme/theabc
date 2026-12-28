import test from 'node:test';
import assert from 'node:assert/strict';
import { giftOffers } from '../src/features/billing/giftPricing.js';

test('Скидка и экономия за весь срок считаются от цены обычного Premium', () => {
  const prices = {
    premium: 299,
    premium_gifts: [
      { days: 30, amount: 299 }, { days: 90, amount: 600 },
      { days: 180, amount: 1000 }, { days: 360, amount: 1800 },
    ],
  };
  assert.deepEqual(giftOffers({ prices, premium_period_days: 30 }), [
    { days: 30, amount: 299, fullPrice: 299, saved: 0, discount: 0 },
    { days: 90, amount: 600, fullPrice: 897, saved: 297, discount: 33 },
    { days: 180, amount: 1000, fullPrice: 1794, saved: 794, discount: 44 },
    { days: 360, amount: 1800, fullPrice: 3588, saved: 1788, discount: 50 },
  ]);
});

test('Цены подарков и длительность периода берутся из профиля', () => {
  assert.deepEqual(giftOffers({ prices: {} }), []);
  const prices = { premium: 200, premium_gifts: [{ days: 60, amount: 510 }] };
  assert.deepEqual(giftOffers({ prices, premium_period_days: 20 }), [
    { days: 60, amount: 510, fullPrice: 600, saved: 90, discount: 15 },
  ]);
});
