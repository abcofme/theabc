import { useRef, useState } from 'react';
import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import ClayText from '../../components/ClayText';
import { Check } from '../../components/ClayIcon';
import { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import { subjects } from './picker';

const fallback = ['Сделать паузу', 'Поговорить', 'Что-то изменить'];
const feedback = ['Похоже', 'В этот раз иначе', 'Пока не знаю'];
const energy = ['Меньше', 'Столько же', 'Больше'];
const outcomes = ['Стало легче', 'Без перемен', 'Стало труднее'];

function Chips({ label, options, value, onChange, disabled }) {
  return <div className="journey-field" role="group" aria-label={label}>
    <ClayText text={label} />
    <div className="journey-chips">
      {options.map(option => <button key={option} type="button" className="clay-raised-sm"
        aria-pressed={option === value} disabled={disabled}
        onClick={() => onChange(value === option ? null : option)}>
        {option === value && <Check size={14} />}{option}
      </button>)}
    </div>
  </div>;
}

// Одна отметка меняет существующую запись. Для неё не нужен ещё один ответ ИИ.
export function Reflection({ entry, diary, onNavigate, onFinished, newest }) {
  const { navigate } = useAppNav();
  const { profile } = useProfile();
  const saved = entry.journey ?? {};
  const [values, setValues] = useState(() => ({
    fit: saved.fit, energy: saved.energy, wish: saved.wish, note: saved.note || '',
  }));
  const [preview, setPreview] = useState(false);
  const [checking, setChecking] = useState(Boolean(onFinished));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const panel = useRef(null);
  const wishes = subjects[saved.test_id]?.[2] ?? fallback;
  const hasNotes = Boolean(values.fit || values.wish || values.energy);

  const save = async (action, outcome) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const note = values.fit === 'В этот раз иначе' ? values.note.trim() || null : null;
      const details = saved.step ? { outcome } : { ...values, note };
      await diary.reflect(entry, { action, ...details });
      if (action === 'attempt') return;
      setChecking(false);
      if (onFinished) onFinished(action);
      else if (action !== 'take') window.Telegram.WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      setError(err.message || 'Не удалось сохранить. Попробуй ещё раз.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const select = (field, options, label) => <Chips label={label} options={options} disabled={busy}
    value={values[field]} onChange={value => setValues(prev => ({ ...prev, [field]: value }))} />;
  const step = saved.step ? saved : entry.suggestion;
  const summary = [
    saved.fit, saved.note, saved.wish && `Хотелось — ${saved.wish.toLowerCase()}`,
    saved.energy && `Сил после — ${saved.energy.toLowerCase()}`,
  ].filter(Boolean);

  return <section className="journey-reflection" ref={panel} aria-label="Мои наблюдения">
    {saved.reviewed && <div>
      <ClayText text={saved.outcome ? 'Результат шага сохранён' : 'Наблюдение сохранено'} />
      {summary.map((line, i) => <p key={i} className="ui-secondary">{line}</p>)}
    </div>}

    {saved.step ? <>
      <div className="journey-step">
        <ClayText text="Мой шаг" /><p>{saved.step}</p>
        {!saved.outcome && <p className="ui-secondary">{saved.check}</p>}
      </div>
      {saved.outcome ? <p role="status">После шага — {saved.outcome.toLowerCase()}.</p>
        : !saved.attempted
        ? <button type="button" className="ui-button ui-button--primary" disabled={busy}
          onClick={() => save('attempt')}>Отметить попытку</button>
        : checking || (saved.attempted) ? <>
        <ClayText text="Как тебе после этого?" />
        {outcomes.map(outcome => <button key={outcome} type="button" className="ui-button ui-button--secondary"
          disabled={busy} onClick={() => save('finish', outcome)}>{outcome}</button>)}
        <button type="button" className="ui-button ui-button--quiet" disabled={busy}
          onClick={() => onFinished ? onFinished('later') : setChecking(false)}>Пока не было случая</button>
        <button type="button" className="ui-button ui-button--quiet" disabled={busy}
          onClick={() => save('defer')}>Больше не предлагать этот шаг</button>
      </> : <button type="button" className="ui-button ui-button--primary"
        onClick={() => setChecking(true)}>Отметить, как прошло</button>}
    </> : !saved.reviewed && (preview && step ? <>
      <ClayText as="h3" text="Один шаг на сегодня" />
      <div className="journey-step"><p>{step.step}</p><ClayText text="Что проверить после" /><p>{step.check}</p></div>
      <button type="button" disabled={busy} className="ui-button ui-button--primary" onClick={() => save('take')}>Попробую сегодня</button>
      {hasNotes && <button type="button" disabled={busy} className="ui-button ui-button--secondary" onClick={() => save('save')}>Оставить только отметки</button>}
      <button type="button" disabled={busy} className="ui-button ui-button--quiet" onClick={() => setPreview(false)}>К моим ответам</button>
    </> : <>
      <div className="journey-say"><DiaryTopicArt testId={saved.test_id} /><ClayText as="h3" text="Что откликается?" /></div>
      {select('fit', feedback, 'Узнаёшь себя в разборе?')}
      {values.fit === 'В этот раз иначе' && <textarea className="ui-input" aria-label="Что было иначе?"
        placeholder="Что было иначе?" value={values.note} rows={2} maxLength={400} disabled={busy}
        onChange={event => setValues({ ...values, note: event.target.value })} />}
      {select('wish', wishes, 'Чего хотелось в тот момент?')}
      {select('energy', energy, 'Что стало с силами?')}
      <p className="ui-muted">Эти отметки дополнят запись для отчётов.{!profile.free_access && ' Листики не списываются.'}</p>
      {step && <button type="button" className="ui-button ui-button--primary" disabled={busy}
        onClick={() => { setPreview(true); panel.current.scrollIntoView({ block: 'nearest' }); }}>Что попробовать сегодня?</button>}
      <button type="button" className={`ui-button ui-button--${step ? 'quiet' : 'primary'}`} disabled={busy || !hasNotes}
        onClick={() => save('save')}>Сохранить и закончить</button>
    </>)}
    {error && <p role="alert" className="ui-secondary">{error}</p>}
    {saved.reviewed && newest && saved.test_id && (
      <button type="button" className="ui-button ui-button--secondary" onClick={() => {
        onNavigate?.();
        navigate({ tab: 'tests', testId: saved.test_id });
      }}>К другим вопросам теста</button>
    )}
  </section>;
}
