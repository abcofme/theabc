import { appStorage } from '../guide/mode.js';
const keyFor = (owner, key) => `diary_draft_${owner}_${key}`;

export function entryDraftKey(day, focus) {
  return focus ? `focus:${day}:${focus.test_id}:${focus.question}` : `new:${day}`;
}

// В карточке и в запросе на разбор вопрос уже выводится отдельно от текста записи.
export function splitEntry(value, focus) {
  const text = value.trim();
  if (!focus || !text.startsWith(focus.question)) return { text };
  return { text: text.slice(focus.question.length).trim(), focus };
}

// Старые записи и черновики состояли из двух полей.
function draftText(entry) {
  if (!entry?.reaction) return entry?.event || '';
  if (!entry.event) return entry.reaction;
  return `Событие: ${entry.event}\n\nРеакция: ${entry.reaction}`;
}

export function readDraft(owner, key, initial, focus) {
  if (key) {
    const raw = readTextDraft(owner, key);
    try {
      const saved = raw && JSON.parse(raw);
      if (typeof saved?.text === 'string') return saved.text;
      if (typeof saved?.event === 'string' && typeof saved?.reaction === 'string') return draftText(saved);
    } catch { /* При ошибке открываем исходную запись. */ }
    if (focus) {
      // Прежняя форма по результату теста хранила событие и реакцию как две строки.
      const reaction = readTextDraft(owner, key + ':reaction');
      return focus.question + '\n\n' + draftText({ event: raw, reaction });
    }
  }
  return draftText(initial);
}

export function saveDraft(owner, key, text) {
  const saved = Boolean(key) && saveTextDraft(owner, key, text ? JSON.stringify({ text }) : '');
  if (saved && key.startsWith('focus:')) saveTextDraft(owner, key + ':reaction', '');
  return saved;
}

export function clearDraft(owner, key) {
  saveDraft(owner, key, '');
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
