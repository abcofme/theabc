import { ArrowRight, ChevronRight } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import { Question } from '../diary/DialogTurns';
import useJourney from '../path/useJourney';
import { ideas } from '../path/observations';
import { situation } from './context';
import { themes } from './route';
import sleep from '../../assets/intro/diary-night.webp';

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
