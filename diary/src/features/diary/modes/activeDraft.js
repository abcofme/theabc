import { readNote, writeNote } from '../../quest/route.js';
import { readDraft, readTextDraft, saveDraft } from '../drafts.js';
import { readMarkedDraft } from '../../path/night/fragment.js';
import { asEntry, resume, threadKey } from './conversation.js';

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

// Раньше в общем поле лежали и текст из переписки, и ещё не отправленная
// реплика. Выделяем старый диалог только при совпадении с его метаданными.
export function editorDrafts(owner, key, focus, guided) {
  const text = readDraft(owner, key, null, focus);
  const original = threadKey(owner, key);
  if (guided) return { chatKey: key, chat: readActive(original, text) };

  const chatKey = 'chat:' + key;
  const chatText = readDraft(owner, chatKey);
  const chat = readActive(threadKey(owner, chatKey), chatText);
  const old = readActive(original, text);
  if (chatText || chat.turns.length || chat.outgoing || chat.style ||
      !(old.turns.length || old.outgoing || old.style)) {
    return { chatKey, chat, note: resume('', text) };
  }
  // Вечерняя игра могла дописать абзац после последнего сообщения.
  const night = readMarkedDraft(readTextDraft(owner, key))?.night;
  const wordsStart = text.length - old.words.length;
  const split = night && night.from >= wordsStart ? night.from : text.length;
  const note = resume('', text.slice(split));
  if (note.words) old.words = text.slice(wordsStart, split).replace(/\n\n$/, '');
  return { chatKey, chat: old, note, legacy: true };
}

export function separateLegacyDraft(owner, key, focus) {
  // Повторное открытие или другая вкладка могли уже разделить черновики.
  const { legacy, chatKey, chat, note } = editorDrafts(owner, key, focus, false);
  if (!legacy) return;
  const original = threadKey(owner, key);
  if (!saveDraft(owner, chatKey, asEntry(chat)) || !storeActive(threadKey(owner, chatKey), chat)) return;
  if (saveDraft(owner, key, note.words)) storeActive(original, null);
}

export function clearActiveChats(owner) {
  const prefix = threadKey(owner, '');
  const drafts = ['topic', 'discussion', 'chat'].map(kind => `diary_draft_${owner}_${kind}:`);
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix) || drafts.some(start => key.startsWith(start))) localStorage.removeItem(key);
    }
  } catch { /* Доступ к локальному хранилищу закрыт. */ }
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Вкладка без хранилища. */ }
}
