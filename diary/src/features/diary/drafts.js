const keyFor = (owner, key) => `diary_draft_${owner}_${key}`;

// При редактировании общей записи разделяем только явно подписанные части.
// Свободный текст сохраняем целиком в первом поле.
function fields(event = '', reaction = '') {
  if (!reaction && /^Событие:/i.test(event)) {
    const parts = event.split(/\r?\nРеакция:/i);
    if (parts.length === 2) return { event: parts[0].slice('Событие:'.length).trim(), reaction: parts[1].trim() };
  }
  return { event, reaction };
}

export function readDraft(owner, key, initial) {
  if (key) {
    try {
      const saved = JSON.parse(localStorage.getItem(keyFor(owner, key)));
      if (typeof saved?.text === 'string') return fields(saved.text);
      if (typeof saved?.event === 'string' && typeof saved?.reaction === 'string') {
        return { event: saved.event, reaction: saved.reaction };
      }
    } catch { /* При ошибке открываем исходную запись. */ }
  }
  return fields(initial?.event, initial?.reaction);
}

export function saveDraft(owner, key, { event, reaction }) {
  return Boolean(key) && saveTextDraft(owner, key, event || reaction ? JSON.stringify({ event, reaction }) : '');
}

export function clearDraft(owner, key) {
  if (!key) return;
  try { localStorage.removeItem(keyFor(owner, key)); } catch { /* Хранилище может быть недоступно. */ }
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
