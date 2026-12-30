import { useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { Question } from '../diary/DialogTurns';
import useJourney from '../path/useJourney';
import { ideas } from '../path/observations';
import { situation } from './context';
import { themes } from './route';
import sleep from '../../assets/intro/diary-night.webp';
import work from '../../assets/intro/topic-work.webp';
import moon from '../../assets/intro/topic-rest.webp';
import fire from '../../assets/ember/still.webp';
import brain from '../../assets/icons/brain.webp';

const themeArt = [work, moon, fire, brain];

export function Start({ choose, pause, resume, modes, chatTopics }) {
  const { profile } = useProfile();
  const { openPath } = useAppNav();
  const [more, toggle] = useState(false);
  return <div className="q-scene q-start">
    <Question active prompt="Что у тебя на уме?">
      <small>{chatTopics ? 'Можно просто выговориться или вместе найти решение.'
        : modes ? 'В диалоге я учитываю твои записи и тесты.' : 'Выбери тему или напиши своими словами.'}</small>
    </Question>
    {modes}
    {modes && <strong className="mode-topics">{chatTopics ? 'С чего начнём разговор?' : 'Или выбери тему'}</strong>}
    <div className="q-grid">
      {themes.map(({ title }, i) => <button key={title} className="q-tile" onClick={() => choose(i)}>
        <img src={themeArt[i]} alt="" />{title}
      </button>)}
    </div>
    {resume && <button className="q-resume" type="button" onClick={() => openPath('journey')}>
      Продолжить «{themes[resume.concern].title}» <ChevronRight size={16} />
    </button>}
    <div className="q-buttons">
      <button className="q-link" type="button" aria-expanded={more} onClick={() => toggle(!more)}>
        {more ? 'Свернуть' : 'Что получу?'}
      </button>
      {!modes && <button className="q-link" type="button" onClick={pause}>Писать без подсказок <ChevronRight size={16} /></button>}
    </div>
    {more && chatTopics && <p className="q-copy">Выбери тему и расскажи, что происходит. В любой момент можно собрать запись из своих слов и проверить её перед сохранением.</p>}
    {more && !chatTopics && <ol className="q-preview">
      <li><b>Сейчас</b>Запиши, что беспокоит, и выбери один шаг.</li>
      <li><b>Завтра</b>Отметь, как прошла попытка. Любой итог пригодится.</li>
      <li><b>За неделю</b>Увидишь в отчёте, что повторяется и какие действия помогают.</li>
      {!profile.free_access && <li>Записи бесплатны. За тесты получишь листики на ответы и отчёты.</li>}
    </ol>}
  </div>;
}

export function Pause({ run, next, back }) {
  const custom = situation(run.hint, run.concern).action;
  const steps = ideas[run.concern].slice(1);
  if (custom) steps.unshift(custom);
  const { openPath } = useAppNav();
  return <div className="q-scene">
    <Question active prompt={themes[run.concern].cue}>
      <small>Выбери один шаг.</small>
    </Question>
    {steps.map(action =>
      <button key={action} className="q-option" aria-pressed={run.action === action}
        onClick={() => next({ action })}>{action}<ChevronRight size={20} /></button>)}
    <div className="q-buttons">
      <button className="q-link" onClick={back}>Назад</button>
      {run.concern === 1
        ? <button className="q-link" onClick={() => openPath('night')}>Игра «Перед сном»</button>
        : <button className="q-link" onClick={() => openPath('yarn')}>Распутать клубок</button>}
    </div>
  </div>;
}

export function Insight({ run, today, next, back }) {
  const { openPath } = useAppNav();
  const night = run.concern === 1;
  const { log } = useJourney();
  const described = Boolean(log?.[today]?.morning);
  if (night && run.resting) return <div className="q-scene">
    <div className="q-heading"><img src={sleep} alt="" />
      <h2 className="q-title">{run.day < today ? described ? 'Утро записано!' : 'Доброе утро!' : 'До утра!'}</h2></div>
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    {run.day < today && described ? null : run.day < today
      ? <button className="ui-button ui-button--primary" onClick={() => openPath('morning')}>Как спалось? <ArrowRight /></button>
      : <p className="q-copy">Утром здесь можно будет рассказать, как спалось.</p>}
    <button className="q-link" onClick={back}>Продолжить путь</button>
  </div>;
  return <div className="q-scene">
    <Question active prompt="Шаг выбран!">
      <small>{[
        'После попытки проверим, стало ли спокойнее.',
        'Утром расскажешь, как спалось.',
        'Завтра проверим, удалось ли сберечь силы.',
        'Завтра проверим, легче ли переключиться.',
      ][run.concern]}</small>
    </Question>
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
