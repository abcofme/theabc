import { week, winterForDay } from './winter.js';
import { readFirstRun } from '../auth/firstRun.js';

// Общий домен с основной Азбукой. Выбор на полигоне хранится отдельно.
export const appearanceKeyFor = base => base === '/test/' ? 'azbuka-test:appearance:v1' : 'azbuka:appearance:v1';
export const appearanceKey = appearanceKeyFor(import.meta.env?.BASE_URL);
export const appearanceNames = {
  auto: 'По календарю',
  light: 'Светлая', dark: 'Тёмная',
  cocoa: 'Какао', moon: 'Лунная ночь', rink: 'Каток', clock: 'Куранты',
  pine: 'Ёлка', post: 'Почта', citrus: 'Цитрус',
};

export function readAppearance() {
  try {
    const saved = (import.meta.env?.BASE_URL === '/test/' && readFirstRun() ? sessionStorage : localStorage).getItem(appearanceKey);
    if (Object.hasOwn(appearanceNames, saved)) return saved;
  } catch { /* Без хранилища можно менять тему в открытой вкладке. */ }
  return 'auto';
}

export function saveAppearance(choice) {
  if (!Object.hasOwn(appearanceNames, choice)) return false;
  try {
    (import.meta.env?.BASE_URL === '/test/' && readFirstRun() ? sessionStorage : localStorage).setItem(appearanceKey, choice);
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
