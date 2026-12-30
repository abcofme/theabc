import { reviseNight } from '../path/night/fragment.js';

const keyFor = (owner, key) => `diary_draft_${owner}_${key}`;

export function entryDraftKey(day, focus) {
  return focus ? `focus:${day}:${focus.test_id}:${focus.question}` : `new:${day}`;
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
      if (focus && typeof saved?.answer === 'string') return saved.answer;
      if (typeof saved?.text === 'string') {
        // Раньше в поле подставляли сам вопрос. Убираем его только из старых черновиков.
        const text = saved.text.trimStart();
        if (focus && text.startsWith(focus.question)) return text.slice(focus.question.length).trimStart();
        return saved.text;
      }
      if (typeof saved?.event === 'string' && typeof saved?.reaction === 'string') return draftText(saved);
    } catch { /* При ошибке открываем исходную запись. */ }
    if (focus) {
      // Прежняя форма по результату теста хранила событие и реакцию как две строки.
      const reaction = readTextDraft(owner, key + ':reaction');
      return draftText({ event: raw, reaction });
    }
  }
  return draftText(initial);
}

export function saveDraft(owner, key, text) {
  if (!key) return false;
  const focused = key.startsWith('focus:');
  const draft = focused ? { answer: text } : { text };
  if ((import.meta.env?.BASE_URL ?? '/test/') === '/test/' && text && key.startsWith('new:')) {
    const night = reviseNight(readTextDraft(owner, key), text);
    if (night) draft.night = night;
  }
  const saved = saveTextDraft(owner, key, text ? JSON.stringify(draft) : '');
  if (saved && focused) saveTextDraft(owner, key + ':reaction', '');
  return saved;
}

export function clearDraft(owner, key) {
  saveDraft(owner, key, '');
}

// Черновик дополнения — один текст без шагов
export function readTextDraft(owner, key) {
  try { return localStorage.getItem(keyFor(owner, key)) || ''; } catch { return ''; }
}

export function saveTextDraft(owner, key, text) {
  try {
    if (!text) localStorage.removeItem(keyFor(owner, key));
    else localStorage.setItem(keyFor(owner, key), text);
    return true;
  } catch {
    return false;
  }
}
