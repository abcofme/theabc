import { createContext, lazy, Suspense, useContext, useRef, useState } from 'react';
import { Plus } from '../../components/ClayIcon';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { readTextDraft, saveTextDraft } from './drafts';
import { appendDictated, useDictation } from './useDictation';
import { analysisLock, formatLeaves } from './utils';

const WebApp = window.Telegram.WebApp;
const AdditionPage = lazy(() => import('./AdditionPage'));
const OpenAddition = createContext(null);

// Форма живёт над экраном дневника. При смене карточки или получении
// ответа открытый черновик остаётся привязан к той же записи.
export function EntryAdditions({ diary, children }) {
  const [selected, select] = useState(null);
  const entry = selected && (diary.entries.find(item => item.id === selected.entry.id) || selected.entry);
  const close = () => {
    const trigger = selected.trigger;
    select(null);
    requestAnimationFrame(() => {
      if (!trigger.isConnected) return;
      trigger.focus({ preventScroll: true });
      trigger.scrollIntoView({ block: 'nearest' });
    });
  };
  return <OpenAddition.Provider value={select}>
    {children}
    {entry && <AdditionForm key={entry.id} entry={entry} diary={diary} onClose={close} />}
  </OpenAddition.Provider>;
}

export default function AddToEntry({ entry }) {
  const open = useContext(OpenAddition);
  if (!open || !entry?.id) return null;
  return <button type="button" className="ui-button ui-button--quiet entry-append mt-2"
    aria-haspopup="dialog" onClick={event => open({ entry, trigger: event.currentTarget })}>
    <Plus size={16} /> Дополнить запись
  </button>;
}

// Дополнение к сохранённой записи: что вспомнилось позже или о чём спросил дневник
function AdditionForm({ entry, diary, onClose }) {
  const { profile, isPremium } = useProfile();
  const canAnswer = !analysisLock(profile);
  const cost = !isPremium ? ' · ' + formatLeaves(profile.prices.diary_answer) : '';
  const pending = diary.isPending(entry.id);
  const entryId = entry.id;
  const owner = currentUser()?.id || 'current';
  const draftKey = `addition:${entryId}`;
  const [text, setText] = useState(() => readTextDraft(owner, draftKey));
  const [saved, setSaved] = useState(true);
  const [sending, setSending] = useState(null);
  const submitting = useRef(false);
  const fieldRef = useRef(null);
  const changeText = value => { setText(value); setSaved(saveTextDraft(owner, draftKey, value)); };
  const dictation = useDictation(dictated => {
    changeText(appendDictated(text, dictated));
    requestAnimationFrame(() => { if (fieldRef.current) fieldRef.current.scrollTop = fieldRef.current.scrollHeight; });
  });

  const submit = async analyze => {
    if (submitting.current || pending || dictation.busy || !text.trim()) return;
    submitting.current = true;
    setSending(analyze ? 'answer' : 'save');
    try {
      await diary.addAddition(entry, text.trim(), analyze);
      saveTextDraft(owner, draftKey, '');
      WebApp.HapticFeedback?.notificationOccurred('success');
      onClose();
      if (currentUser()?.id === owner) window.dispatchEvent(new Event('diary:appended'));
    } catch (err) {
      WebApp.showAlert(err.message || 'Не удалось сохранить дополнение. Попробуйте ещё раз.');
      submitting.current = false;
      setSending(null);
    }
  };

  return <Suspense fallback={<p role="status">Открываю запись…</p>}>
    <AdditionPage entry={entry} pending={pending} canAnswer={canAnswer} cost={cost} dictation={dictation}
      text={text} saved={saved} changeText={changeText} fieldRef={fieldRef}
      sending={sending} submit={submit} onClose={onClose} />
  </Suspense>;
}
