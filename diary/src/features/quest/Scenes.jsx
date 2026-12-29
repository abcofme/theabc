import { useState } from 'react';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import { Question } from '../diary/DialogTurns';
import { ideas, recentDays } from '../path/observations';
import { readJourney } from '../path/journey';
import { formatDay } from '../reports/reportTypes';
import { situation } from './context';
import { themes, contrast } from './route';
import sleep from '../../assets/intro/diary-night.webp';
import work from '../../assets/intro/topic-work.webp';
import moon from '../../assets/intro/topic-rest.webp';
import fire from '../../assets/ember/still.webp';
import brain from '../../assets/icons/brain.webp';

const themeArt = [work, moon, fire, brain];

export function Start({ choose, pause }) {
  const [more, toggle] = useState(false);
  return <div className="q-scene q-start">
    <Question active prompt="Что у тебя на уме?">
      <small>За пару минут найдём шаг. Завтра проверим, как он сработал.</small>
    </Question>
    <div className="q-grid">
      {themes.map(({ title }, i) => <button key={title} className="q-tile" onClick={() => choose(i)}>
        <img src={themeArt[i]} alt="" />{title}
      </button>)}
    </div>
    <div className="q-buttons">
      <button className="q-link" type="button" aria-expanded={more} onClick={() => toggle(!more)}>
        {more ? 'Свернуть' : 'Что получу?'}
      </button>
      <button className="q-link" type="button" onClick={pause}>Писать без подсказок <ChevronRight size={16} /></button>
    </div>
    {more && <ol className="q-preview">
      <li><b>Сейчас</b>Сравни напряжение до выбора шага и при мысли о нём.</li>
      <li><b>Завтра</b>Отметь, как прошла попытка. Любой итог пригодится.</li>
      <li><b>За неделю</b>Увидишь в отчёте, что повторяется и какие действия помогают.</li>
      <li>Записи бесплатны. За тесты получишь листики на ответы и отчёты.</li>
    </ol>}
  </div>;
}

export function Pause({ run, next, back }) {
  const custom = situation(run.hint, run.concern).action;
  const steps = ideas[run.concern].slice(1);
  if (custom) steps.unshift(custom);
  const [action, choose] = useState(run.action);
  const [after, mark] = useState(run.after);
  const { openPath } = useAppNav();
  return <div className="q-scene">
    <Question active prompt={themes[run.concern].cue}>
      <small>{action ? 'Представь свой шаг.' : 'Выбери один шаг.'}</small>
    </Question>
    {steps.map(text =>
      <button key={text} className="q-option" aria-pressed={action === text} onClick={() => {
        if (action !== text) mark(null);
        choose(text);
      }}>{text}{text === action && <Check size={23} strokeWidth={3} />}</button>)}
    {action && <>
      <fieldset className="stand-tension">
        <legend>Какое напряжение при мысли о шаге?</legend>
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
  return <div className="q-score" aria-label="Напряжение до выбора и при мысли о шаге">
    <span>Вначале<b>{run.before}</b></span><ArrowRight size={23} /><span>При мысли о шаге<b>{run.after}</b></span>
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
    {run.day < today
      ? <button className="ui-button ui-button--primary" onClick={() => openPath('morning')}>Отметить сон и силы <ArrowRight /></button>
      : <p className="q-copy">Утром здесь можно будет отметить сон и силы.</p>}
    <button className="q-link" onClick={back}>Продолжить путь</button>
  </div>;
  return <div className="q-scene">
    <Question active prompt={contrast(run.before, run.after)}>
      <small>Это первая отметка. Сам шаг ещё предстоит проверить.</small>
    </Question>
    <Score run={run} />
    <small className="ui-secondary">{[
      'После попытки проверим, стало ли спокойнее.',
      'Утром сравним вечернее напряжение, сон и запас сил.',
      'Завтра отметим, удалось ли сберечь силы.',
      'Завтра проверим, легче ли переключиться.',
    ][run.concern]}</small>
    {previous && <small className="ui-secondary">В прошлый раз · {formatDay(previous.day)} · {previous.before} → {previous.after}</small>}
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    <button className="ui-button ui-button--primary" onClick={() => next('quiz')}>Подобрать тест <ArrowRight size={20} /></button>
    <p className="ui-muted">5 вопросов о том, что тебе сейчас важно</p>
    {night && <button className="q-option" onClick={() => next('insight', { resting:true })}>Отложить до утра</button>}
    <div className="q-buttons">
      <button className="q-link" onClick={back}>Изменить шаг</button>
      <button className="q-link" onClick={() => next('record', { focus: null })}>Сразу в дневник <ChevronRight size={16} /></button>
    </div>
  </div>;
}
