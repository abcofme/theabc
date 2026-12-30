import test from 'node:test';
import assert from 'node:assert/strict';
import { analysisLock, dictationAccess } from '../src/features/diary/utils.js';
import { canBuyPremium } from '../src/features/billing/premium.js';
import { reportGoal } from '../src/features/diary/standGoal.js';
import { standLevels } from '../src/features/diary/weekCards.js';
import { OFFER_WITHOUT_PRICES, PREMIUM_OFFER_TEXT, PUBLIC_OFFER_TEXT } from '../src/features/legal/offer.js';

const profile = {
  access_level: 'Free', balance: 0, prices: { diary_answer: 16, report: 61 },
  categories: [{ tests: [{ passed: true }] }], dictation_trial: false,
};
const week = Array.from({ length: 5 }, (_, id) => ({ id, journey: { step: 'Отдохнуть', outcome: 'Стало легче' } }));

test('Бесплатный период открывает ответы и отчёты при нулевом балансе независимо от наличия цен', () => {
  for (const prices of [profile.prices, {}, { premium: 299, premium_gifts: [{ days: 30, amount: 299 }] }]) {
    const active = { ...profile, prices, free_access: true };
    assert.equal(analysisLock(active), null);
    assert.equal(reportGoal(active, week).available, true);
    assert.equal(standLevels(active, week)[3], true);
    assert.equal(reportGoal(active, []).available, false);
    const withoutTests = { ...active, categories: [{ tests: [{ passed: false }] }] };
    assert.equal(analysisLock(withoutTests).action, 'tests');
    assert.ok(reportGoal(withoutTests, week).lock);
  }
});

test('Баннер и покупка Premium доступны до и после окончания бесплатного периода', () => {
  for (const free_access of [true, false]) {
    const user = { ...profile, free_access, payments_enabled: true, premium_autorenew: true };
    assert.equal(canBuyPremium(user), true);
    assert.equal(canBuyPremium({ ...user, payments_enabled: false }), false);
    assert.equal(canBuyPremium({ ...user, access_level: 'Premium' }), false);
    assert.equal(canBuyPremium({ ...user, autorenew_amount: 299 }), false);
  }
});

test('В бесплатный период перед оплатой видны тарифы Premium и подарков без цен за листики', () => {
  assert.doesNotMatch(OFFER_WITHOUT_PRICES, /₽|299|рубл/);
  for (const text of [PREMIUM_OFFER_TEXT, PUBLIC_OFFER_TEXT]) {
    assert.match(text, /299 ₽/);
    assert.match(text, /90 дней — 600 ₽/);
    assert.match(text, /оплаченные дни добавляются после окончания/);
  }
  assert.doesNotMatch(PREMIUM_OFFER_TEXT, /16 листиков|3 \(три\) рубля|48 ₽/);
  assert.match(PUBLIC_OFFER_TEXT, /16 листиков \(48 ₽\)/);
});

test('После бесплатного периода снова учитываются баланс и подписка', () => {
  const expired = { ...profile, free_access: false };
  assert.equal(analysisLock(expired).action, 'billing');
  assert.equal(reportGoal(expired, week).missing, profile.prices.report);
  assert.equal(analysisLock({ ...expired, access_level: 'Premium' }), null);
  assert.equal(reportGoal(expired, week, true).available, true);
});

test('Диктовка в бесплатный период доступна и после пробной записи', () => {
  for (const dictation_trial of [true, false]) {
    assert.equal(dictationAccess({ ...profile, free_access: true, dictation_trial }), 'open');
    assert.equal(dictationAccess({ ...profile, dictation_unlimited: true, dictation_trial }), 'open');
    assert.equal(dictationAccess({ ...profile, access_level: 'Premium', dictation_trial }), 'open');
    assert.equal(dictationAccess({ ...profile, free_access: false, dictation_trial }), dictation_trial ? 'trial' : 'locked');
  }
});
