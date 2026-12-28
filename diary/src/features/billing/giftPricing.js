// Цена к оплате приходит с сервера. Для сравнения берём столько же обычных периодов Premium.
export function giftOffers({ prices, premium_period_days: periodDays = 30 }) {
  return (prices.premium_gifts ?? []).map(({ days, amount }) => {
    const fullPrice = days / periodDays * prices.premium;
    const saved = fullPrice - amount;
    return { days, amount, fullPrice, saved, discount: Math.round(saved * 100 / fullPrice) };
  });
}
