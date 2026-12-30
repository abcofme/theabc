export function hasPremiumRenewal(profile) {
  return profile.premium_autorenew && profile.autorenew_amount != null;
}

// Бесплатный период не мешает покупке. Оплаченные дни добавятся после него.
export function canBuyPremium(profile) {
  return profile.payments_enabled && profile.access_level !== 'Premium' && !hasPremiumRenewal(profile);
}
