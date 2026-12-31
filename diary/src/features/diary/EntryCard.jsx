import { useProfile } from '../../context/profile';
import { formatLeaves } from './utils';
import ClayText from '../../components/ClayText';
import { lazy, Suspense } from 'react';
import { Trash2, Activity, PenLine, Leaf } from '../../components/ClayIcon';
import EntryGame from './EntryGame';
import AddToEntry from './EntryAddition';
import ResultContent from '../../components/ResultContent';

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

// analysis: pending | done | ask | idle | locked (см. analysisState)
export default function EntryCard({ entry, analysis, onDelete, onRetry, onEdit, diary, topicSaved }) {
  const { profile, isPremium } = useProfile();
  const cost = !isPremium ? ' · ' + formatLeaves(profile.prices.diary_answer) : '';
  const dialogue = !entry.reaction && (entry.journey?.question || entry.journey?.dialogue);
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
      {(analysis === 'idle' || analysis === 'locked') && <AddToEntry entry={entry} />}
      {(analysis === 'pending' || analysis === 'done') && (
        <EntryGame entry={entry} pending={analysis === 'pending'} diary={diary} />
      )}

      {/* Дневник не стал делать разбор: попросил дописать запись или дал кризисный ответ — шкалу не показываем */}
      {analysis === 'ask' && (
        <>
          <Reply text={entry.portrait_match_explanation} />
          {!profile.free_access && <p className="ui-muted mt-2">Листики за этот ответ не списаны.</p>}
          <AddToEntry entry={entry} />
          <button
            onClick={onEdit}
            className="ui-button ui-button--secondary mt-4"
          >
            <PenLine size={16} /> Изменить запись
          </button>
        </>
      )}

      {analysis === 'idle' && (
        <button
          onClick={onRetry}
          className="ui-button ui-button--secondary mt-4"
        >
          <Activity size={16} /> Получить ответ дневника{cost}
        </button>
      )}
    </article>
  );
}
