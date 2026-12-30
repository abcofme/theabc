import { readNote, writeNote } from '../../quest/route';
import { resume, threadKey } from './conversation';

// Кэш только незавершённой записи. Нужен для разделения текста черновика
// и ещё не отправленных слов после закрытия вкладки.
export function readActive(key, text) {
  let raw;
  try { raw = localStorage.getItem(key); } catch { /* Резерв во вкладке. */ }
  return resume(raw || readNote(key), text);
}

export function storeActive(key, active) {
  const { turns = [], outgoing, draft, prepared, style } = active || {};
  const raw = turns.length || outgoing || style ? JSON.stringify({ turns, draft, outgoing, prepared, style }) : '';
  try {
    if (outgoing || style || turns.some(turn => turn.id)) {
      localStorage.setItem(key, raw);
      writeNote(key, '');
      return true;
    }
    localStorage.removeItem(key);
  } catch {
    writeNote(key, raw);
    return false;
  }
  return writeNote(key, raw);
}

export function clearActiveChats(owner) {
  const prefix = threadKey(owner, '');
  const drafts = ['topic', 'discussion'].map(kind => `diary_draft_${owner}_${kind}:`);
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix) ||
        (import.meta.env.BASE_URL === '/test/' && drafts.some(start => key.startsWith(start)))) localStorage.removeItem(key);
    }
  } catch { /* Доступ к локальному хранилищу закрыт. */ }
}
