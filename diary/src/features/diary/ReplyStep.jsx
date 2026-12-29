import { useRef, useState } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import still from '../../assets/ember/still.webp';
import joy from '../../assets/ember/joy.webp';
import star from '../../assets/ember/star.webp';
import { nextActions } from './standAttempts';
import './reply-step.css';

const outcomes = ['Стало легче', 'Без перемен', 'Стало труднее'];

function Ember({ happy }) {
  return <picture className="reply-ember" aria-hidden="true">
    <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
    <img src={happy ? joy : still} width="64" height="64" alt="" draggable="false" />
  </picture>;
}

function StepLink({ saved, onOpen }) {
  const label = saved.outcome ? 'Итог задания' : saved.step ? 'Как прошло задание?' : 'Открыть задание';
  return <button type="button" className="reply-step-link" onClick={onOpen}>
    <Ember />
    <span>{label}<small>{saved.outcome || (saved.step ? 'Отметить результат' : 'Что попробовать в жизни')}</small></span>
    <ChevronRight size={18} />
  </button>;
}

// Решение о том, что именно можно взять в работу, принимает сервер.
// После принятия он возвращает шаг в journey вместо suggestion.
export default function ReplyStep({ entry, diary, onOpen, showStep, onFinished }) {
  const saved = entry.journey ?? {};
  const stand = import.meta.env.BASE_URL === '/test/';
  const task = saved.step ? saved : entry.suggestion;
  const panel = useRef(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [deferred, setDeferred] = useState(false);
  const [error, setError] = useState('');
  if (entry.id === diary?.guideEntryId || !task?.step || !entry.version || !diary?.reflect) return null;
  if (onOpen) return <StepLink saved={saved} onOpen={onOpen} />;

  const save = async (action, outcome) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      // При take API заменяет все четыре старые отметки. Передаём их без изменений.
      const { fit, wish, energy, note } = saved;
      const details = action === 'take' ? { fit, wish, energy, note } : { outcome };
      await diary.reflect(entry, { action, ...details });
      setDeferred(action === 'defer');
      if (!onFinished) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }));
      onFinished?.(action);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить. Попробуй ещё раз.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const title = saved.outcome ? 'Задание выполнено!' : saved.step ? 'Задание принято' : deferred ? 'Шаг отложен' : 'Задание от огонька';
  return <div className="reply-step" ref={panel} aria-busy={busy}>
    <div className="reply-step__status" role="status">
      <Ember key={title} happy={!!saved.outcome} />
      <div>
        <b>{title} {saved.outcome && <img className="reply-star" src={star} alt="Звезда за попытку" />}</b>
        {saved.outcome ? <>«{saved.outcome}». Звезда за попытку твоя! Добавлю это наблюдение в отчёт за этот период.</>
          : saved.step ? 'Попробуй в жизни и отметь результат. Звезда твоя при любом ответе.'
            : stand ? 'Попробуй этот шаг, чтобы получить звезду.' : 'Попробуй и расскажи, как прошло. За это на шкале недели загорится звезда.'}
      </div>
    </div>
    {showStep && <div className="reply-step__text">{task.step}</div>}
    {!saved.outcome && (saved.step ? <>
      {stand && !saved.attempted ?
        <button type="button" className="ui-button ui-button--primary" disabled={busy}
          onClick={() => save('attempt')}>Отметить попытку</button>
        : <><div className="reply-step__check">{stand ? 'Что дальше?' : task.check || 'Как тебе после шага?'}</div>
      <div role="group" aria-label={stand ? 'Что дальше?' : 'Как стало после шага?'} className="reply-step__outcomes">
        {(stand ? nextActions : outcomes).map(outcome => <button key={outcome} type="button" className="ui-button ui-button--secondary"
          disabled={busy} onClick={() => save('finish', outcome)}>{outcome}</button>)}
      </div></>}
      <button type="button" className="ui-button ui-button--quiet" disabled={busy}
        onClick={() => save('defer')}>Отложить шаг</button>
    </> : <button type="button" className="ui-button ui-button--primary" disabled={busy}
      onClick={() => save('take')}>Принять задание</button>)}
    {error && <div role="alert" className="ui-secondary">{error}</div>}
  </div>;
}
