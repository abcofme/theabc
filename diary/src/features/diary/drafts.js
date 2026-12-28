import { appStorage } from '../guide/mode.js';
const keyFor = (owner, key) => `diary_draft_${owner}_${key}`;

// Старые записи и черновики состояли из двух полей.
function draftText(entry) {
  if (!entry?.reaction) return entry?.event || '';
  if (!entry.event) return entry.reaction;
  return `Событие: ${entry.event}\n\nРеакция: ${entry.reaction}`;
}

export function readDraft(owner, key, initial) {
  if (key) {
    try {
      const saved = JSON.parse(appStorage().getItem(keyFor(owner, key)));
      if (typeof saved?.text === 'string') return saved.text;
      if (typeof saved?.event === 'string' && typeof saved?.reaction === 'string') return draftText(saved);
    } catch { /* При ошибке открываем исходную запись. */ }
  }
  return draftText(initial);
}

export function saveDraft(owner, key, text) {
  return Boolean(key) && saveTextDraft(owner, key, text ? JSON.stringify({ text }) : '');
}

export function clearDraft(owner, key) {
  if (!key) return;
  try { appStorage().removeItem(keyFor(owner, key)); } catch { /* Хранилище может быть недоступно. */ }
}

// Черновик дополнения — один текст без шагов
export function readTextDraft(owner, key) {
  try { return appStorage().getItem(keyFor(owner, key)) || ''; } catch { return ''; }
}

export function saveTextDraft(owner, key, text) {
  try {
    if (!text) appStorage().removeItem(keyFor(owner, key));
    else appStorage().setItem(keyFor(owner, key), text);
    return true;
  } catch {
    return false;
  }
}
