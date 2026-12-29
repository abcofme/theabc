import { week, winterForDay } from './winter.js';

// Общий домен с основной Азбукой. Выбор на полигоне хранится отдельно.
export const appearanceKey = 'azbuka-test:appearance:v1';
export const appearanceNames = {
  auto: 'По календарю',
  light: 'Светлая', dark: 'Тёмная',
  cocoa: 'Какао', moon: 'Лунная ночь', rink: 'Каток', clock: 'Куранты',
  pine: 'Ёлка', post: 'Почта', citrus: 'Цитрус',
};

export function readAppearance() {
  try {
    const saved = localStorage.getItem(appearanceKey);
    if (Object.hasOwn(appearanceNames, saved)) return saved;
  } catch { /* Без хранилища можно менять тему в открытой вкладке. */ }
  return 'auto';
}

export function saveAppearance(choice) {
  if (!Object.hasOwn(appearanceNames, choice)) return false;
  try {
    localStorage.setItem(appearanceKey, choice);
    return true;
  } catch { return false; }
}

export function previewWinter(today, choice) {
  if (choice === 'light' || choice === 'dark') return null;
  const scheduled = winterForDay(today);
  const selected = week.find(item => item.id === choice);
  if (!selected) return scheduled;
  // Смена декораций не меняет дату дневника и вопрос дня.
  return { ...selected, question: scheduled?.question ?? 'Что сегодня подарило тебе немного тепла?' };
}
