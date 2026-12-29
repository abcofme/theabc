import { entryDraftKey, readDraft, saveDraft } from '../../diary/drafts.js';

function append(previous, text) {
  const part = text.trim();
  if (!part || ('\n\n' + previous.trim() + '\n\n').includes('\n\n' + part + '\n\n')) return previous;
  return previous.trim() ? previous + '\n\n' + part : part;
}

// Читаем текущую версию при нажатии, в том числе правки из другой вкладки.
export function transferToDiary(owner, today, story, note = '') {
  const key = entryDraftKey(today);
  const old = readDraft(owner, key);
  const text = append(append(old, note), story);
  // Сервер принимает одно поле длиной до двух прежних полей с разделителями.
  if (Array.from(text).length > 2 * 12000 + 'Событие: \n\nРеакция: '.length) return 'long';
  if (!text.trim() || (text !== old && !saveDraft(owner, key, text))) return 'error';
  return 'ready';
}
