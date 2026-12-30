import { format } from 'date-fns';
import { analysisTestProgress } from '../../context/profile.js';

// Такую оценку бэкенд ставит, когда ИИ не делал разбор (см. NO_ANALYSIS_SCORE в backend/api/main.py)
export const NO_ANALYSIS_SCORE = -1;

// День записи — строка YYYY-MM-DD в часовом поясе пользователя: так же её хранит бэкенд
export const dayKey = (date) => format(date, 'yyyy-MM-dd');

// Идентификатор назначается при создании: дописывание старой записи не меняет ее место.
export const newestEntryFirst = (a, b) => b.id - a.id;

// plural(4, ['тест', 'теста', 'тестов']) → 'теста'
export function plural(n, [one, few, many]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

// Баланс и цены функций — в листиках: formatLeaves(50) → '50 листиков'
export const formatLeaves = n => `${n.toLocaleString('ru-RU')} ${plural(Math.abs(n), ['листик', 'листика', 'листиков'])}`;

export const daysLabel = n => `${n} ${plural(n, ['день', 'дня', 'дней'])}`;

// После пропуска длина серии обнуляется, а уже полученные награды остаются в профиле.
export function streakProgress(days, bonuses) {
  const rewards = (bonuses || []).filter(b => b.streak_days).sort((a, b) => a.streak_days - b.streak_days);
  const next = rewards.find(b => !b.done);
  let hint;
  if (!rewards.length) hint = '';
  else if (!next) hint = 'Все бонусы получены';
  else if (!days) hint = `За ${daysLabel(next.streak_days)} подряд`;
  else if (days >= next.streak_days) hint = 'Бонус за новую запись';
  else hint = `До бонуса ещё ${daysLabel(next.streak_days - days)}`;
  return { rewards, next, hint };
}

// Почему дневник не может ответить и куда вести пользователя (action: tests | billing | bonuses). null — ответ доступен
export function analysisLock(profile) {
  if (!profile) return { text: null };
  if (analysisTestProgress(profile).covered === 0) {
    return {
      text: 'Пройди любой тест, чтобы дневник мог ответить',
      action: 'tests',
    };
  }
  if (!profile.free_access && profile.access_level !== 'Premium' && profile.balance < profile.prices.diary_answer) {
    if (profile.payments_enabled === false) {
      return { text: 'Для ответа не хватает листиков. Посмотреть доступные бонусы', action: 'bonuses' };
    }
    return { text: 'Баланс закончился — пополни его или оформи Premium, и дневник снова будет отвечать', action: 'billing' };
  }
  return null;
}

// Пока профиль загружается, доступ проверяет сервер. Пробу учитываем
// только при отсутствии полного доступа к диктовке.
export function dictationAccess(profile) {
  if (!profile || profile.dictation_unlimited || profile.free_access || profile.access_level === 'Premium') return 'open';
  return profile.dictation_trial ? 'trial' : 'locked';
}

// Что показать под записью вместо ответа дневника или вместе с ним
export function analysisState(entry, isPending, lock) {
  if (isPending) return 'pending';
  const score = entry.portrait_match_score;
  if (score === NO_ANALYSIS_SCORE) return 'ask';
  if (score !== null && score !== undefined) return 'done';
  return lock ? 'locked' : 'idle';
}

// Сервер возвращает все записи запрошенных дней, в том числе пустой список после удаления.
export function replaceDiaryDays(previous, entries, days) {
  const next = Object.fromEntries(Object.entries(previous).filter(([, entry]) => !days.has(entry.date)));
  for (const entry of entries) {
    const date = entry.date.slice(0, 10);
    if (days.has(date)) next[entry.id] = { ...entry, date };
  }
  return next;
}
