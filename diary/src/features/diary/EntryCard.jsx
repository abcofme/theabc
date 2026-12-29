import { useProfile } from '../../context/profile';
import { formatLeaves } from './utils';
import ClayText from '../../components/ClayText';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import { Trash2, Activity, PenLine, Leaf, Plus } from '../../components/ClayIcon';
import EntryGame from './EntryGame';
import { readTextDraft, saveTextDraft } from './drafts';
import DictationField from './DictationField';
import { appendDictated, useDictation } from './useDictation';
import ResultContent from '../../components/ResultContent';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const StandPriority = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('../reports/PriorityEditor')) : null;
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
  const [priorityBusy, setPriorityBusy] = useState(false);
  const owner = currentUser()?.id || 'current';
  const draftKey = `addition:${entryId}`;
  const [text, setText] = useState(() => readTextDraft(owner, draftKey));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fieldRef = useRef(null);
  const fieldId = useId();
  const changeText = value => { setText(value); saveTextDraft(owner, draftKey, value); };
  const dictation = useDictation(dictated => {
    changeText(appendDictated(text, dictated));
    requestAnimationFrame(() => { if (fieldRef.current) fieldRef.current.scrollTop = fieldRef.current.scrollHeight; });
  });

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(Math.max(field.scrollHeight, 120), 320)}px`;
  }, [text]);

  useEffect(() => {
    const field = fieldRef.current;
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  }, []);

  const submit = async analyze => {
    if (isSubmitting || priorityBusy || !text.trim()) return;
    setIsSubmitting(true);
    try {
      await onSubmit(text.trim(), analyze);
      saveTextDraft(owner, draftKey, '');
      WebApp.HapticFeedback?.notificationOccurred('success');
      onClose();
    } catch (err) {
      WebApp.showAlert(err.message || 'Не удалось сохранить дополнение. Попробуйте ещё раз.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mt-5 flex flex-col gap-3">
      <label htmlFor={fieldId} className="text-lg leading-6 font-semibold"><ClayText text="Что хочешь добавить?" /></label>
      <DictationField dictation={dictation} disabled={isSubmitting}>
        <textarea
          id={fieldId}
          ref={fieldRef}
          rows={4}
          value={text}
          disabled={isSubmitting}
          readOnly={dictation.busy}
          onChange={(e) => changeText(e.target.value)}
          placeholder="Что было дальше, какие ещё появились чувства и мысли…"
          className="ui-input resize-none"
        />
      </DictationField>
      {StandPriority && !entry.journey?.priority?.value && (entry.portrait_match_score ?? 0) >= 0 && <Suspense fallback={<span>Ищу приоритет…</span>}>
        <StandPriority entry={entry} onBusy={setPriorityBusy} disabled={isSubmitting || dictation.busy} />
      </Suspense>}
      {canAnswer && <p className="ui-muted">Дневник перечитает запись вместе с дополнением и ответит заново{cost}</p>}
      <div className="flex gap-3">
        <button type="button" onClick={onClose} disabled={isSubmitting || priorityBusy} className="ui-button ui-button--outline w-auto!">Позже</button>
        <button type="button" onClick={() => submit(canAnswer)} disabled={!text.trim() || isSubmitting || dictation.busy || priorityBusy} className="ui-button ui-button--primary flex-1">
          {isSubmitting ? 'Сохраняю…' : canAnswer ? 'Отправить дневнику' : 'Сохранить'}
        </button>
      </div>
      {StandPriority && canAnswer && <button type="button" className="ui-button ui-button--secondary"
        disabled={!text.trim() || isSubmitting || dictation.busy || priorityBusy} onClick={() => submit(false)}>
        Дополнить бесплатно без ответа</button>}
    </div>
  );
}

// analysis: pending | done | ask | idle | locked (см. analysisState)
export default function EntryCard({ entry, analysis, onDelete, onRetry, onEdit, onAddition, diary }) {
  const { profile, isPremium } = useProfile();
  const cost = StandPriority && !isPremium ? ' · ' + formatLeaves(profile.prices.diary_answer) : '';
  const [adding, setAdding] = useState(false);
  const [showPriority, setPriority] = useState(false);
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
        <SavedTurn entry={entry}>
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
        <div className="mt-4">
          <Label>Дополнение</Label>
          <ResultContent content={entry.addition} contents={false} compact variant="entry" />
        </div>
      )}

      {!dialogue && addition}
      {(analysis === 'pending' || analysis === 'done') && (
        <EntryGame entry={entry} pending={analysis === 'pending'} diary={diary} />
      )}

      {/* Дневник не стал делать разбор: попросил дописать запись или дал кризисный ответ — шкалу не показываем */}
      {analysis === 'ask' && (
        <>
          <Reply text={entry.portrait_match_explanation} />
          <p className="ui-muted mt-2">Листики за этот ответ не списаны.</p>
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
      {StandPriority && !adding && ['idle','locked'].includes(analysis) && <details
        className="mt-3" onToggle={event => setPriority(event.currentTarget.open)}>
        <summary className="cursor-pointer py-2 font-semibold">{entry.journey?.priority?.value
          ? 'Мой приоритет · ' + entry.journey.priority.value : 'Что было важнее всего?'}</summary>
        {showPriority && <Suspense fallback={<span>Открываю приоритет…</span>}>
          <StandPriority entry={entry} />
        </Suspense>}
      </details>}
    </article>
  );
}
