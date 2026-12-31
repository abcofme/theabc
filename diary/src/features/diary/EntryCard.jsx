import { useProfile } from '../../context/profile';
import { formatLeaves } from './utils';
import ClayText from '../../components/ClayText';
import { lazy, Suspense, useState, useRef } from 'react';
import { Trash2, Activity, PenLine, Leaf, Plus } from '../../components/ClayIcon';
import EntryGame from './EntryGame';
import { readTextDraft, saveTextDraft } from './drafts';
import { appendDictated, useDictation } from './useDictation';
import ResultContent from '../../components/ResultContent';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const AdditionPage = lazy(() => import('./AdditionPage'));
const SavedTurn = lazy(() => import('./DialogTurns').then(m => ({ default: m.SavedTurn })));

const Label = ({ children }) => (
  <span className="entry-label"><ClayText text={children} /></span>
);

// Уточняющие вопросы и кризисные ответы всегда показываем полностью.
function Reply({ text }) {
  return (
    <div className="diary-reply">
      <p className="diary-reply__head"><Leaf size={22} className="text-[var(--ui-sage)]" aria-hidden="true" /><ClayText text="Ответ дневника" /></p>
      <ResultContent content={text} contents={false} compact variant="reply" />
    </div>
  );
}

// Дополнение к сохранённой записи: что вспомнилось позже или о чём спросил дневник
function AdditionForm({ entry, canAnswer, onSubmit, onClose, cost }) {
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
    if (submitting.current || dictation.busy || !text.trim()) return;
    submitting.current = true;
    setSending(analyze ? 'answer' : 'save');
    try {
      await onSubmit(text.trim(), analyze);
      saveTextDraft(owner, draftKey, '');
      WebApp.HapticFeedback?.notificationOccurred('success');
      onClose();
      if (!analyze) requestAnimationFrame(() => {
        document.querySelector(`#diary-entry-${entryId} .diary-addition`)?.scrollIntoView({ block: 'end' });
      });
    } catch (err) {
      WebApp.showAlert(err.message || 'Не удалось сохранить дополнение. Попробуйте ещё раз.');
      submitting.current = false;
      setSending(null);
    }
  };

  return <Suspense fallback={<p role="status">Открываю запись…</p>}>
    <AdditionPage entry={entry} canAnswer={canAnswer} cost={cost} dictation={dictation}
      text={text} saved={saved} changeText={changeText} fieldRef={fieldRef}
      sending={sending} submit={submit} onClose={onClose} />
  </Suspense>;
}

// analysis: pending | done | ask | idle | locked (см. analysisState)
export default function EntryCard({ entry, analysis, onDelete, onRetry, onEdit, onAddition, diary, topicSaved }) {
  const { profile, isPremium } = useProfile();
  const cost = !isPremium ? ' · ' + formatLeaves(profile.prices.diary_answer) : '';
  const [adding, setAdding] = useState(false);
  const dialogue = !entry.reaction && (entry.journey?.question || entry.journey?.dialogue);
  // В «ask» запись переписывают целиком через «Дописать», пока идёт разбор — ждём его
  const canAdd = onAddition && ['done', 'idle', 'locked'].includes(analysis);
  const addition = canAdd && (adding ? (
    <AdditionForm
      entry={entry}
      cost={cost}
      canAnswer={analysis !== 'locked'}
      onSubmit={onAddition}
      onClose={() => setAdding(false)}
    />
  ) : (
    <button onClick={() => setAdding(true)} className="ui-button ui-button--quiet mt-2">
      <Plus size={16} /> Дополнить запись
    </button>
  ));

  return (
    <article id={`diary-entry-${entry.id}`} className={`ui-card diary-entry relative${dialogue ? ' dialog-record' : ''}`}>
      <button
        onClick={onDelete}
        aria-label="Удалить запись"
        className="ui-icon-button absolute top-2 right-2"
      >
        <Trash2 size={16} />
      </button>
      {dialogue ? <Suspense fallback={<p>{entry.event}</p>}>
        <SavedTurn entry={entry} pending={analysis === 'pending'}>
          <ResultContent content={entry.event} contents={false} compact variant="entry" />
        </SavedTurn>
      </Suspense> : <>
      {entry.journey?.question && <h2 className="journey-context text-lg text-balance"><ClayText text={entry.journey.question} /></h2>}
      <div>
        {(entry.reaction || !entry.journey?.question) && <Label>{entry.reaction ? 'Событие' : 'Запись'}</Label>}
        <div className={entry.reaction ? 'entry-event' : undefined}>
          <ResultContent content={entry.event} contents={false} compact variant="entry" />
        </div>
      </div>
      {entry.reaction && <div className="mt-4">
        <Label>Реакция</Label>
        <ResultContent content={entry.reaction} contents={false} compact variant="entry" />
      </div>}
      </>}
      {entry.addition && (
        <div className="mt-4 diary-addition">
          <Label>Дополнение</Label>
          <ResultContent content={entry.addition} contents={false} compact variant="entry" />
        </div>
      )}

      {topicSaved && <p role="status" className="ui-secondary mt-2">
        Запись сохранена. Она войдёт в отчёты «Мои реакции» и «Повторяющиеся события».
      </p>}
      {!dialogue && addition}
      {(analysis === 'pending' || analysis === 'done') && (
        <EntryGame entry={entry} pending={analysis === 'pending'} diary={diary} />
      )}

      {/* Дневник не стал делать разбор: попросил дописать запись или дал кризисный ответ — шкалу не показываем */}
      {analysis === 'ask' && (
        <>
          <Reply text={entry.portrait_match_explanation} />
          {!profile.free_access && <p className="ui-muted mt-2">Листики за этот ответ не списаны.</p>}
          <button
            onClick={onEdit}
            className="ui-button ui-button--secondary mt-4"
          >
            <PenLine size={16} /> Дописать
          </button>
        </>
      )}

      {analysis === 'idle' && !adding && (
        <button
          onClick={onRetry}
          className="ui-button ui-button--secondary mt-4"
        >
          <Activity size={16} /> Получить ответ дневника{cost}
        </button>
      )}

      {dialogue && addition}
    </article>
  );
}
