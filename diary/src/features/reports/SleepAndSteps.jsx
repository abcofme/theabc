import { useEffect, useRef, useState } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { overviewPath } from '../diary/useDiary';
import { weekRange } from '../diary/reportWeek';
import PauseHistory from '../path/PauseHistory';
import useJourney from '../path/useJourney';
import { themes } from '../quest/route';
import { formatDay } from './reportTypes';
import { sleepAndSteps } from './sleepWeek';
import moon from '../../assets/intro/diary-night.webp';
import './sleep-and-steps.css';
import '../path/PauseHistory.css';

const sections = { sleep: 'Сон и паузы', steps: 'Шаги' };

function Sleep({ rows, open }) {
  return <>
    <div className="sleep-actions">
      <button type="button" className="ui-button ui-button--secondary" onClick={() => open('night')}>Перед сном</button>
      <button type="button" className="ui-button ui-button--primary" onClick={() => open('morning')}>Моё утро</button>
    </div>
    {rows.length ? <PauseHistory rows={rows} />
      : <p className="ui-secondary">Сохрани вечерний шаг или расскажи, как спалось. Здесь появятся твои заметки.</p>}
  </>;
}

function Steps({ topics, open }) {
  const [selected, select] = useState(null);
  const topic = topics.find(row => row.concern === selected) ?? topics[0];
  const name = row => themes[row.concern]?.title ?? 'Другие шаги';
  return <>
    {topics.length > 1 ? <div className="ui-chips" role="group" aria-label="Что беспокоит">
      {topics.map(row => <button key={row.concern} type="button" aria-pressed={row === topic}
        onClick={() => select(row.concern)}>{name(row)}</button>)}
    </div> : topic && <h3>{name(topic)}</h3>}
    {topic?.actions.map(([action, attempts]) => <div key={action} className="sleep-action">
      <b>{action}</b>
      {attempts.map(({ day, outcome, source }, i) => <p key={i}><time dateTime={day}>{formatDay(day)}
        {source && <small>{source}</small>}</time>{outcome}</p>)}
    </div>)}
    {!topic ? <p className="ui-secondary">Попробуй шаг и выбери, что делать дальше. Здесь сохранятся твои решения.</p>
      : topic.actions.length === 1 && <p className="ui-secondary">Попробуй другой шаг по этой теме, чтобы сравнить решения.</p>}
    <button type="button" className="ui-button ui-button--primary" onClick={() => open('journey')}>Мой путь</button>
  </>;
}

export default function SleepAndSteps({ showSteps }) {
  const { today } = useTheme();
  const { openPath } = useAppNav();
  const { log } = useJourney();
  const [results, setResults] = useState(null);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let stop = false;
    const changed = () => refresh(v => v + 1);
    api(overviewPath(today)).then(res => { if (!stop) setResults(res.entries); })
      .catch(() => { if (!stop) setResults(false); });
    window.addEventListener('diary:changed', changed);
    window.addEventListener('diary:answered', changed);
    return () => {
      stop = true;
      window.removeEventListener('diary:changed', changed);
      window.removeEventListener('diary:answered', changed);
    };
  }, [today, revision]);
  const data = sleepAndSteps(log, today, results || []);
  const [selected, select] = useState(null);
  const section = selected ?? (showSteps || (!data.history.length && data.topics.length) ? 'steps' : 'sleep');
  const panel = useRef(null);
  useEffect(() => {
    if (!showSteps) return;
    panel.current.open = true;
    panel.current.scrollIntoView({ block: 'start' });
  }, [showSteps]);
  return <details className="sleep-report" ref={panel} onToggle={e => {
    if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'start' });
  }}>
    <summary className="ui-card profile-tile">
      <img className="profile-tile__art" src={moon} alt="" />
      <span className="flex-1 min-w-0">
        <ClayText className="profile-tile__title" text="Сон и шаги" />
        <span className="profile-tile__caption">Вечера, утра и шаги за неделю</span>
      </span>
      <ChevronRight className="profile-tile__arrow" size={16} />
    </summary>
    <div className="ui-card sleep-body">
      <p className="ui-secondary">{weekRange(data.start, today)} · {section === 'steps' ? 'Дневник и отметки на устройстве' : 'На этом устройстве'}</p>
      <div className="ui-segmented" role="group" aria-label="Мои отметки">
        {Object.entries(sections).map(([id, title]) => <button key={id} type="button"
          aria-pressed={section === id} onClick={() => select(id)}>{title}</button>)}
      </div>
      {section === 'sleep' && <Sleep rows={data.history} open={openPath} />}
      {results === false && <button className="ui-button ui-button--quiet" onClick={() => refresh(v => v + 1)}>
        Шаги дневника не загрузились. Повторить
      </button>}
      {section === 'steps' && results === null && <p role="status">Загружаю задания…</p>}
      {section === 'steps' ? <Steps topics={data.topics} open={openPath} />
        : <button type="button" className="ui-button ui-button--quiet" onClick={() => openPath('track')}>
          Вся история <ChevronRight size={16} />
        </button>}
    </div>
  </details>;
}
