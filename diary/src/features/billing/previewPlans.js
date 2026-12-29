import { addDays, addMonths } from 'date-fns';

// Гипотезы для макета. Доступ профиля и цены настоящей кассы не меняются.
export const trialDays = 21;
export const plans = [
  { months: 1, title: '1 месяц', price: 390 },
  { months: 3, title: '3 месяца', price: 990 },
  { months: 6, title: 'Полгода', price: 1740 },
  { months: 12, title: 'Год', price: 2940 },
];

export const savings = plan => plans[0].price * plan.months - plan.price;
const key = userId => 'azbuka-test-billing:v1:' + userId;
const active = (access, now) => access?.until > now ? access : null;
const empty = () => ({ access: null, cards: [] });

export function readPreview(userId) {
  try {
    const data = JSON.parse(localStorage.getItem(key(userId)));
    if (Array.isArray(data?.cards)) {
      const cards = data.cards.filter(card => Number.isFinite(card?.id) && typeof card.message === 'string'
        && plans.some(plan => plan.months === card.months));
      return { tried: Boolean(data.tried), access: active(data.access, Date.now()), cards };
    }
  } catch { /* Без хранилища можно пройти все экраны в текущем сеансе. */ }
  return empty();
}

export function readDemoAccess(userId) {
  return readPreview(userId).access;
}

export function storePreview(userId, data) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(data));
    window.dispatchEvent(new Event('preview-access'));
    return true;
  } catch { return false; }
}

// Здесь нет платёжного или подарочного токена. Открытку можно принять один раз
// в этом же браузере, как если бы пользователь был получателем.
export function previewChange(data, action, now = Date.now()) {
  const access = active(data.access, now);
  if (action.kind === 'reset') return empty();
  if (action.kind === 'trial') {
    if (access || data.tried) return data;
    return { ...data, tried: true, access: {
      kind: 'trial', title: 'Пробный период', until: addDays(now, trialDays).getTime(),
    } };
  }
  if (action.kind === 'compose') {
    if (!plans.some(plan => plan.months === action.plan?.months) || !action.message.trim()) return data;
    const card = { id: now, months: action.plan.months, message: action.message.trim().slice(0, 250) };
    return { ...data, cards: [card, ...data.cards].slice(0, 25) };
  }
  const card = data.cards.find(item => item.id === action.id);
  if (action.kind === 'delete') return { ...data, cards: data.cards.filter(item => item !== card) };
  if (action.kind !== 'plan' && action.kind !== 'gift') return data;
  const gift = action.kind === 'gift';
  if (gift && (!card || card.accepted)) return data;
  const plan = plans.find(item => item.months === (gift ? card.months : action.plan?.months));
  if (!plan) return data;
  const until = addMonths(access?.until ?? now, plan.months).getTime();
  return {
    ...data,
    cards: gift ? data.cards.map(item => item === card ? { ...item, accepted: now, until } : item) : data.cards,
    access: { kind: action.kind, title: plan.title, until },
  };
}
