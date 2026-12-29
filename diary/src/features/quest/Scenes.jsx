import { useState } from 'react';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import { Question } from '../diary/DialogTurns';
import { ideas, recentDays } from '../path/observations';
import { readJourney } from '../path/journey';
import { formatDay } from '../reports/reportTypes';
import { themes, contrast } from './route';
import sleep from '../../assets/intro/diary-night.webp';
import work from '../../assets/intro/topic-work.webp';
import moon from '../../assets/intro/topic-rest.webp';
import fire from '../../assets/ember/still.webp';
import brain from '../../assets/icons/brain.webp';
import anya from '../../assets/intro/anya-avatar.webp';
import star from '../../assets/ember/star.webp';

const themeArt = [work, moon, fire, brain];

export function Start({ choose }) {
  const { openPath, openBilling } = useAppNav();
  return <div className="q-scene q-start">
    <Question active prompt="Что у тебя на уме?">
      <small>Найдём шаг на сегодня. Завтра сверим итог.</small>
    </Question>
    <div className="q-grid">
      {themes.map(({ title }, i) => <button key={title} className={'q-tile q-tile-' + i} onClick={() => choose(i)}>
        <img src={themeArt[i]} alt="" />{title}
      </button>)}
    </div>
    <div className="q-grid q-examples">
      <button className="q-tale" onClick={() => openPath('story')}>
        <img src={anya} alt="" /><span>История Ани<small>Первый отчёт</small></span>
      </button>
      <button className="q-tale" onClick={() => openBilling()}>
        <img src={star} alt="" /><span>Premium<small>Сравнить недели</small></span>
      </button>
    </div>
    <small className="ui-muted">Для пробы используй вымышленные ситуации</small>
  </div>;
}

export function Pause({ run, next, back }) {
  const [action, choose] = useState(run.action);
  const [after, mark] = useState(run.after);
  const { openPath } = useAppNav();
  return <div className="q-scene">
    <Question active prompt={themes[run.concern].cue}>
      <small>{action ? 'Представь свой шаг.' : 'Выбери один шаг.'}</small>
    </Question>
    {ideas[run.concern].slice(1).map(text =>
      <button key={text} className="q-option" aria-pressed={action === text} onClick={() => {
        if (action !== text) mark(null);
        choose(text);
      }}>{text}{text === action && <Check size={23} strokeWidth={3} />}</button>)}
    {action && <>
      <fieldset className="stand-tension">
        <legend>А теперь какое напряжение?</legend>
        <div>{[1,2,3,4,5].map(n => <button className="clay-raised-sm" key={n} aria-pressed={after === n} onClick={() => mark(n)}>{n}</button>)}</div>
        <span><small>Спокойно</small><small>Сильное</small></span>
      </fieldset>
      <button className="ui-button ui-button--primary" disabled={!after} onClick={() => next({ after, action })}>Сравнить <ArrowRight size={19} /></button>
    </>}
    <div className="q-buttons">
      <button className="q-link" onClick={back}>Назад</button>
      <button className="q-link" onClick={() => openPath('yarn')}>Распутать клубок</button>
    </div>
  </div>;
}

export function Score({ run }) {
  return <div className="q-score" aria-label="Напряжение до и после">
    <span>До<b>{run.before}</b></span><ArrowRight size={23} /><span>После<b>{run.after}</b></span>
  </div>;
}

export function Insight({ run, today, next, back }) {
  const { openPath } = useAppNav();
  const night = run.concern === 1;
  const previous = recentDays(readJourney().log, run.day).reverse().find(row =>
    row.day !== run.day && row.before && row.after && row.concern === run.concern);
  if (night && run.resting) return <div className="q-scene">
    <div className="q-heading"><img src={sleep} alt="" />
      <h2 className="q-title">{run.day < today ? 'Доброе утро!' : 'До утра!'}</h2></div>
    <p className="q-copy">Вечернее напряжение · {run.before} → {run.after}</p>
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    <button className="ui-button ui-button--primary" onClick={() => openPath('morning')}>Отметить сон и силы <ArrowRight /></button>
    <button className="q-link" onClick={back}>Продолжить путь</button>
  </div>;
  return <div className="q-scene">
    <Question active prompt={contrast(run.before, run.after)} />
    <Score run={run} />
    {previous && <small className="ui-secondary">В прошлый раз · {formatDay(previous.day)} · {previous.before} → {previous.after}</small>}
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    <button className="ui-button ui-button--primary" onClick={() => next('quiz')}>Подобрать тест <ArrowRight size={20} /></button>
    <p className="ui-muted">5 вопросов · 1 тест из 20</p>
    {night && <button className="q-option" onClick={() => next('insight', { resting:true })}>Отложить до утра</button>}
    <div className="q-buttons">
      <button className="q-link" onClick={back}>Изменить шаг</button>
      <button className="q-link" onClick={() => next('record', { focus: null })}>Сразу в дневник <ChevronRight size={16} /></button>
    </div>
  </div>;
}
