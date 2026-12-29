import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight } from '../../components/ClayIcon';
import { currentUser } from '../../utils/platform';
import { useTheme } from '../../context/theme';
import { appendDictated, useDictation } from '../diary/useDictation';
import DictationField from '../diary/DictationField';
import { entryDraftKey, readDraft, saveDraft } from '../diary/drafts';
import { illustrations } from '../diary/topicArt';
import { themes } from '../diary/picker';
import { concerns, dailyMark, ideas, insight, measures, morningReturn, nightPairs, recentDays, sleepSummary } from './observations';
import { PauseComparison } from './Marks';
import { readJourney, recordDay, setJourney } from './journey';
import useJourney from './useJourney';
import moon from '../../assets/intro/diary-night.webp';
import curious from '../../assets/intro/diary-curious.webp';
import joy from '../../assets/intro/diary-joy.webp';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';

const stand = import.meta.env.BASE_URL === '/test/';
const tension = ['tension', 'Какое сейчас напряжение?', 'Спокойно', 'Сильное'];

function Scale({ labels, value, onSet }) {
  const [, label, low, high] = labels;
  return <fieldset className="pause-scale">
    <legend>{label}</legend>
    <div>{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-pressed={value === n}
      onClick={() => onSet(n)}>{n}</button>)}</div>
    <small><span>{low}</span>{high}</small>
  </fieldset>;
}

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
    <p>В упражнении по мотивам КПТ мы отделяем событие от мысли о нём, ищем другой взгляд и сравниваем ощущения. Вечером можно записать, что отложить до утра.</p>
    <p>Это самонаблюдение. Оно не заменяет консультацию и не гарантирует улучшения сна.</p>
    <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/thought-record/">Как вести запись мыслей · NHS ↗</a>
    <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/how-to-fall-asleep-faster-and-sleep-better/">Подготовка ко сну · NHS ↗</a>
  </details>;
}

export function Pause({ night, choose, open, go, close }) {
  const { today } = useTheme();
  const [step, setStep] = useState(0);
  const [concern, setConcern] = useState(night ? 1 : null);
  const [before, setBefore] = useState(null);
  const [after, setAfter] = useState(null);
  const [view, setView] = useState('after');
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
    const current = setJourney({ before, after, concern, goal: action, task: { action, day: today, ...(stand && { concern }) } });
    const recorded = recordDay(today, { before, after, concern, lastMark: 'after', ...(evening && { night: true, ...(stand && { nightAction: action }) }) });
    if (!current || !recorded) setWarning('Отметки доступны до закрытия страницы.');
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
    <div className="path-dashes" aria-label={'Шаг ' + (step + 1) + ' из 3'}>
      {[0, 1, 2].map(n => <i key={n} data-lit={step >= n} />)}
    </div>
    {step === 0 && <>
      <Say image={art} title={evening ? 'Что не даёт уснуть?' : 'Что крутится в голове?'}>
        <p>Можно начать с одной фразы. Сравним, как тебе до и после.</p>
      </Say>
      <section className="ui-card pause-card">
        <Scale labels={tension} value={before} onSet={setBefore} />
        {!night && <div className="pause-pills">{concerns.map((label, i) => <button key={label}
          aria-pressed={i === concern} onClick={() => { setConcern(i); setIdea(null); }}>{label}</button>)}</div>}
        <DictationField dictation={dictation}>
          <textarea aria-label="Что сейчас на уме" className="ui-input" rows={5} value={note}
            placeholder={evening ? 'Я снова думаю о завтрашней встрече…' : 'Меня задело, что…'}
            readOnly={dictation.busy} onChange={e => setNote(e.target.value)} />
        </DictationField>
        <p className="ui-muted">Текст можно пропустить. После выхода останутся только отметки и выбранный шаг на этом устройстве. Голос распознаёт сервер Азбуки.</p>
      </section>
      <button className="ui-button ui-button--primary" disabled={!before || concern === null || dictation.busy}
        onClick={() => setStep(1)}>Разложить по полочкам <ArrowRight size={17} /></button>
      {night && !note.trim() && <button className="ui-button ui-button--secondary" disabled={dictation.busy} onClick={() => open('morning')}>Отметить, как спалось</button>}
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
        <Scale labels={['after', 'А сейчас какое напряжение?', 'Спокойно', 'Сильное']} value={after} onSet={setAfter} />
      </section>
      <button className="ui-button ui-button--primary" disabled={!after || !idea} onClick={finish}>Посмотреть, что изменилось</button>
      <button className="ui-button ui-button--quiet" onClick={() => setStep(0)}>Вернуться к мысли</button>
    </>}
    {step === 2 && <>
      <Say image={art} title={evening ? 'Оставим это до утра' : 'Как изменилось состояние?'}>
        <p>Напряжение до и после</p><b className="pause-delta">{before} → {after} из 5</b>
      </Say>
      <div className="ui-card pause-card" role="status">
        <PauseComparison before={before} after={after} view={view} onChange={setView} />
        {view === 'before' ? <p className="pause-note">{note.trim() || concerns[concern]}</p> : <>
          <strong>Что заметил дневник</strong>
          <p>{insight(before, after)}</p>
          <p className="pause-note">Мой шаг · {topic[idea]}</p>
          <p className="ui-secondary">{evening ? 'Завтра отметь, как спалось. Сравним с этим вечером.' : 'Вернись к шагу, когда попробуешь. Сможешь отметить, как всё прошло.'}</p>
        </>}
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

export function Morning({ open }) {
  const { today } = useTheme();
  const { log, task } = readJourney();
  const previous = log?.[today];
  const yesterday = stand && morningReturn(log, today, task, [], 12);
  const [marks, set] = useState(() => Object.fromEntries(measures.filter(([key]) => previous?.[key]).map(([key]) => [key, previous[key]])));
  return <>
    <Say image={moon} title="Как начался твой день?"><p>{yesterday || 'Отметь сон и всё, чем хочется поделиться.'}</p></Say>
    <section className="ui-card pause-card">
      {measures.map(row => <Scale key={row[0]} labels={row} value={marks[row[0]]} onSet={n => set({ ...marks, [row[0]]: n })} />)}
    </section>
    <button className="ui-button ui-button--primary" disabled={!marks.sleep} onClick={() => { recordDay(today, { ...marks, lastMark: 'sleep' }); open('track'); }}>Сохранить отметки</button>
  </>;
}

export function Tracker({ open, go }) {
  const { today } = useTheme();
  const { log } = useJourney();
  const [metric, select] = useState(() => dailyMark(log?.[today]).metric);
  const [view, setView] = useState('after');
  const [reset, ask] = useState(false);
  const days = recentDays(log, today);
  const tensionSelected = metric === 'after';
  const latest = tensionSelected && days.filter(d => d.before && d.after).at(-1);
  const shown = tensionSelected ? view : metric;
  const pairs = !stand && nightPairs(log, today);
  const total = days.filter(d => d[metric]).length;
  return <>
    <Say image={metric === 'sleep' ? moon : joy} title="Как прошла неделя">
      <p>{total ? 'Отметки за последние семь дней по шкале от 1 до 5.' : 'Здесь появятся твои отметки. Начни с одного дня.'}</p>
    </Say>
    <section className="ui-card pause-card">
      <div className="pause-pills">{[...measures, ['after', '', '', '', 'Напряжение']].map(([id,,,, name]) =>
        <button key={id} onClick={() => select(id)} aria-pressed={metric === id}>{name}</button>)}</div>
      {latest && <PauseComparison before={latest.before} after={latest.after} view={view} onChange={setView}
        day={latest.day === today ? 'Сегодня' : format(parseISO(latest.day), 'd MMMM', { locale: ru })} />}
      <div className="pause-chart">{days.map(d => <div key={d.day}>
        <b>{d[shown] ?? '–'}</b>
        <i style={{ height: (d[shown] || 0) * 21 + 4 }} /><span>{format(parseISO(d.day), 'd EEEEEE', { locale: ru })}</span>
      </div>)}</div>
      {metric === 'sleep' && <p className="ui-secondary">{stand ? sleepSummary(log, today) : pairs.count
        ? 'Сон после вечерней разгрузки в среднем ' + pairs.paired + ' из 5. За 30 дней по всем отметкам — ' + pairs.all + '. Пар «вечер и утро» — ' + pairs.count + '. Это наблюдение, без вывода о причинах.'
        : 'Отметь сон на следующее утро после разгрузки. Тогда можно будет сопоставить вечер и утро.'}</p>}
    </section>
    {tensionSelected && !latest
      ? <button className="ui-button ui-button--primary" onClick={() => open('pause')}>Разгрузить голову</button>
      : <button className="ui-button ui-button--primary" onClick={() => open('morning')}>Отметить состояние</button>}
    <button className="ui-button ui-button--secondary" onClick={() => open('night')}>Разгрузиться перед сном</button>
    <button className="ui-button ui-button--secondary" onClick={() => go({ tab: 'profile', section: 'reports' })}>Все отчёты</button>
    <p className="ui-muted">Хранится на этом устройстве до 90 дней с отметками.</p>
    {reset ? <>
      <p>Удалить местные отметки, выбор темы и маленький шаг? Записи дневника сохранятся.</p>
      <button className="ui-button ui-button--secondary" onClick={() => { setJourney(null); ask(false); }}>Удалить отметки</button>
      <button className="ui-button ui-button--quiet" onClick={() => ask(false)}>Отмена</button>
    </> : log && <button className="ui-button ui-button--quiet" onClick={() => ask(true)}>Удалить отметки</button>}
  </>;
}
