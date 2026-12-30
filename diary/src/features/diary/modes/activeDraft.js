import { readNote, writeNote } from '../../quest/route';
import { resume, threadKey } from './conversation';

// Кэш только незавершённой записи. Нужен для разделения текста черновика
// и ещё не отправленных слов после закрытия вкладки. Интервью остаётся во вкладке.
export function readActive(key, text) {
  let raw;
  try { raw = localStorage.getItem(key); } catch { /* Резерв во вкладке. */ }
  return resume(raw || readNote(key), text);
}

export function storeActive(key, active) {
  const { turns = [], outgoing, draft, remember, prepared } = active || {};
  const raw = turns.length || outgoing ? JSON.stringify({ turns, draft, remember, outgoing, prepared }) : '';
  try {
    if (outgoing || turns.some(turn => turn.id)) {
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
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) localStorage.removeItem(key);
    }
  } catch { /* Доступ к локальному хранилищу закрыт. */ }
}
