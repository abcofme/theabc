import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight } from '../../components/ClayIcon';
import { currentUser } from '../../utils/platform';
import { useTheme } from '../../context/theme';
import { appendDictated, useDictation } from '../diary/useDictation';
import DictationField from '../diary/DictationField';
import { entryDraftKey, readDraft, saveDraft } from '../diary/drafts';
import { illustrations } from '../diary/topicArt';
import { themes } from '../diary/picker';
import { concerns, ideas, morningReturn, pauseHistory } from './observations';
import PauseHistory from './PauseHistory';
import { readJourney, recordDay, setJourney } from './journey';
import useJourney from './useJourney';
import moon from '../../assets/intro/diary-night.webp';
import curious from '../../assets/intro/diary-curious.webp';
import joy from '../../assets/intro/diary-joy.webp';

export function Choice({ choose }) {
  return <div className="pause-choices">
    {themes.map(({ name }, i) => <button key={name} onClick={() => choose(i)}>
      <img alt="" src={illustrations[i].image} width="52" height="52" />{name}
    </button>)}
  </div>;
}

export function Say({ image = curious, title, children }) {
  return <div className="pause-say">
    <img alt="" src={image} width="96" height="96" />
    <div><h3>{title}</h3>{children}</div>
  </div>;
}

export function Method() {
  return <details className="pause-method">
    <summary>Откуда эти вопросы?</summary>
    <p>В упражнении по мотивам КПТ мы отделяем событие от мысли о нём, ищем другой взгляд и выбираем, что попробовать. Вечером можно записать, что отложить до утра.</p>
    <p>Это самонаблюдение. Оно не заменяет консультацию и не гарантирует улучшения сна.</p>
    <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/thought-record/">Как вести запись мыслей · NHS ↗</a>
    <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/how-to-fall-asleep-faster-and-sleep-better/">Подготовка ко сну · NHS ↗</a>
  </details>;
}

export function Pause({ night, choose, open, go, close }) {
  const { today } = useTheme();
  const [step, setStep] = useState(0);
  const [concern, setConcern] = useState(night ? 1 : null);
  const [note, setNote] = useState('');
  const [fact, setFact] = useState('');
  const [another, setAnother] = useState('');
  const [idea, setIdea] = useState(null);
  const [warning, setWarning] = useState('');
  const [copied, setCopied] = useState(false);
  const root = useRef(null);
  const dictation = useDictation(text => setNote(v => appendDictated(v, text)));
  const evening = night || concern === 1;
  const topic = ideas[concern];
  const art = evening ? moon : step === 2 ? joy : curious;
  const owner = currentUser()?.id;
  useLayoutEffect(() => { root.current?.closest('.overflow-y-auto')?.scrollTo(0, 0); }, [step]);
  const finish = () => {
    const action = topic[idea];
    const current = setJourney({ concern, goal: action, task: { action, day: today, concern } });
    const recorded = recordDay(today, { unloaded: true, concern,
      ...(evening ? { night: true, nightAction: action, nightEntryId: null } : { pauseAction: action, pauseEntryId:null }) });
    if (!current || !recorded) setWarning('Шаг доступен до закрытия страницы.');
    window.dispatchEvent(new Event('pause-finished'));
    setStep(2);
  };
  const draft = () => {
    const key = entryDraftKey(today);
    const previous = readDraft(owner, key);
    const text = [note.trim(), fact.trim() && 'Факты — ' + fact.trim(), another.trim(),
      'Попробую — ' + topic[idea]].filter(Boolean).join('\n');
    if (!saveDraft(owner, key, [previous, text].filter(Boolean).join('\n\n'))) {
      setWarning('Не получилось перенести текст. Скопируй его перед выходом.');
      return;
    }
    setCopied(true);
    go({ tab: 'diary', date: today, compose: true, freshDraft: true });
  };
  return <div ref={root} className="pause-flow">
    {step === 0 && <>
      <Say image={art} title={evening ? 'Что не даёт уснуть?' : 'Что крутится в голове?'}>
        <p>{evening ? 'Оставь здесь мысль до утра.' : 'Выбери тему и добавь пару слов, если хочешь.'}</p>
      </Say>
      <section className="ui-card pause-card">
        {!night && <div className="pause-pills">{concerns.map((label, i) => <button key={label}
          aria-pressed={i === concern} onClick={() => { setConcern(i); setIdea(null); }}>{label}</button>)}</div>}
        <DictationField dictation={dictation}>
          <textarea aria-label="Что сейчас на уме" className="ui-input" rows={5} value={note}
            placeholder={evening ? 'Я снова думаю о завтрашней встрече…' : 'Меня задело, что…'}
            readOnly={dictation.busy} onChange={e => setNote(e.target.value)} />
        </DictationField>
        <p className="ui-muted">На устройстве останется только выбранный шаг. Голос распознаёт сервер Азбуки.</p>
      </section>
      <button className="ui-button ui-button--primary" disabled={concern === null || dictation.busy}
        onClick={() => setStep(1)}>Разложить по полочкам <ArrowRight size={17} /></button>
      {night && !note.trim() && <button className="ui-button ui-button--secondary" disabled={dictation.busy} onClick={() => open('morning')}>Рассказать, как спалось</button>}
      <Method />
    </>}
    {step === 1 && <>
      <Say image={art} title={topic[0]}><p>Выбери один небольшой шаг. Остальное может подождать.</p></Say>
      <section className="ui-card pause-card">
        {note.trim() && <p className="pause-note">{note}</p>}
        <label>{evening ? 'Что может подождать до утра?' : 'Что произошло на самом деле?'}
          <textarea rows={2} className="ui-input" placeholder="Если хочется уточнить…" value={fact} onChange={e => setFact(e.target.value)} /></label>
        <label>{evening ? 'С чего начнёшь завтра?' : 'Как ещё можно это увидеть?'}
          <textarea rows={2} className="ui-input" placeholder="Можно пропустить" value={another} onChange={e => setAnother(e.target.value)} /></label>
        {topic.slice(1).map((text, i) => <button className="pause-option" key={text} aria-pressed={idea === i + 1}
          onClick={() => setIdea(i + 1)}>{text}{idea === i + 1 && <Check size={18} />}</button>)}
      </section>
      <button className="ui-button ui-button--primary" disabled={!idea} onClick={finish}>Выбрать шаг</button>
      <button className="ui-button ui-button--quiet" onClick={() => setStep(0)}>Вернуться к мысли</button>
    </>}
    {step === 2 && <>
      <Say image={art} title={evening ? 'Оставим это до утра' : 'Шаг выбран'}>
        <p>{evening ? 'Утром расскажи, как спалось.' : 'После попытки расскажи, как всё прошло.'}</p>
      </Say>
      <div className="ui-card pause-card" role="status">
        <strong>{topic[idea]}</strong>
        {(another.trim() || fact.trim() || note.trim()) && <p className="pause-note">{another.trim() || fact.trim() || note.trim()}</p>}
      </div>
      {warning && <p role="alert">{warning}</p>}
      {evening && <button className="ui-button ui-button--primary" onClick={close}>На сегодня всё</button>}
      <button className={'ui-button ' + (evening ? 'ui-button--secondary' : 'ui-button--primary')} disabled={copied} onClick={draft}>Перенести в черновик дневника</button>
      <button className="ui-button ui-button--secondary" onClick={() => open('steps')}>Мой маленький шаг <ChevronRight size={17} /></button>
      <h3>О чём думаешь?</h3>
      <p className="ui-secondary">Пять вопросов помогут выбрать один из 20 тестов.</p>
      <Choice choose={choose} />
    </>}
  </div>;
}

const events = ['Меня разбудил будильник', 'Помню сон', 'Среди ночи не спалось', 'Утро началось с прогулки'];

export function Morning({ open }) {
  const { today } = useTheme();
  const { log, task } = readJourney();
  const previous = log?.[today]?.morning;
  const yesterday = morningReturn(log, today, task, [], 12);
  const [note, edit] = useState(typeof previous === 'string' ? previous : '');
  const [warning, warn] = useState(false);
  const save = () => {
    if (recordDay(today, { morning: note.trim() })) open('track');
    else warn(true);
  };
  return <>
    <Say image={moon} title="Как спалось?">
      <p>{yesterday || 'Что запомнилось с утра?'}</p>
    </Say>
    <section className="ui-card pause-card">
      <label>Моё утро
        <textarea className="ui-input" value={note} rows={3} maxLength={280}
          placeholder="Опиши сон или начало дня…" onChange={e => edit(e.target.value)} />
      </label>
      {!note.trim() && <div className="pause-pills" role="group" aria-label="Что запомнилось">
        {events.map(event => <button key={event} type="button" onClick={() => edit(event)}>{event}</button>)}
      </div>}
      <p className="ui-muted">Эта заметка останется только на этом устройстве.</p>
    </section>
    {warning && <p role="alert">Заметка доступна до закрытия страницы. Скопируй её, чтобы не потерять.</p>}
    <button className="ui-button ui-button--primary" disabled={!note.trim()} onClick={save}>
      {previous ? 'Сохранить изменения' : 'Сохранить утро'}
    </button>
    {warning && <button className="ui-button ui-button--quiet" onClick={() => open('track')}>К истории</button>}
  </>;
}

export function Tracker({ open, go }) {
  const { today } = useTheme();
  const { log } = useJourney();
  const [limit, setLimit] = useState(7);
  const [warning, warn] = useState(false);
  const rows = pauseHistory(log, today, 90);
  const remove = day => {
    if (window.confirm('Удалить эту утреннюю заметку с устройства?')) {
      warn(!recordDay(day, { morning: null }));
    }
  };
  return <>
    <Say image={moon} title="Вечера и утра">
      <p>{rows.length ? 'Здесь собраны твои заметки и выбранные шаги.' : 'Запиши, как начался день, или оставь мысль до утра.'}</p>
    </Say>
    <button className="ui-button ui-button--primary" onClick={() => open('morning')}>
      {log?.[today]?.morning ? 'Изменить утреннюю заметку' : 'Рассказать про утро'}
    </button>
    <button className="ui-button ui-button--secondary" onClick={() => open('night')}>Разгрузиться перед сном</button>
    {warning && <p role="alert">Не удалось удалить заметку с устройства.</p>}
    {rows.length > 0 && <PauseHistory rows={rows.slice(0, limit)} remove={remove} />}
    {rows.length > limit && <button className="ui-button ui-button--quiet" onClick={() => setLimit(limit + 7)}>Показать ещё</button>}
    <button className="ui-button ui-button--secondary" onClick={() => go({ tab: 'reports', section: 'reports' })}>Все отчёты</button>
  </>;
}
