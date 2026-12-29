import { useState } from 'react';
import { ArrowRight, Play, Check, ChevronRight } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import { appendDictated, useDictation } from '../diary/useDictation';
import DictationField from '../diary/DictationField';
import { ideas, recentDays } from '../path/observations';
import { readJourney } from '../path/journey';
import { formatDay } from '../reports/reportTypes';
import { themes, contrast } from './route';
import welcome from '../../assets/intro/diary-welcome.webp';
import motion from '../../assets/intro/diary-welcome-motion.webp';
import thinking from '../../assets/intro/diary-thinking.webp';
import sleep from '../../assets/intro/diary-night.webp';
import joy from '../../assets/intro/diary-joy.webp';
import wink from '../../assets/intro/diary-wink.webp';
import work from '../../assets/intro/topic-work.webp';
import moon from '../../assets/intro/topic-rest.webp';
import fire from '../../assets/ember/still.webp';
import brain from '../../assets/icons/brain.webp';
import star from '../../assets/ember/star.webp';
import anya from '../../assets/intro/anya-avatar.webp';
import clouds from '../../assets/diary-pause/mill-clouds.webp';
import { isGuest } from '../../utils/platform';

const themeArt = [work, moon, fire, brain];

function World() {
  return <div className="q-world" aria-hidden="true">
    <img className="q-clouds" src={clouds} alt="" />
    <div className="q-islet" />
    <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={motion} />
      <img className="q-book" src={welcome} alt="" fetchPriority="high" />
    </picture>
    {[1,2,3,4,5].map(i => <img className={'q-shine q-shine-' + i} key={i} src={star} alt="" />)}
  </div>;
}

export function Start({ choose }) {
  const { openPath } = useAppNav();
  return <div className="q-scene q-start">
    <World />
    <div>
      <h1 className="q-title">Что у тебя на уме?</h1>
      <p className="q-copy">Я твой дневник. За пару минут<br/>найдём один шаг на сегодня.</p>
    </div>
    <div className="q-grid">
      {themes.map(({ title }, i) => <button key={title} className={'q-tile q-tile-' + i} onClick={() => choose(i)}>
        <img src={themeArt[i]} alt="" />{title}
      </button>)}
    </div>
    <button className="q-tale" onClick={() => openPath('story')}>
      <img src={anya} alt="" /><span>История Ани<small>От первой мысли до отчёта</small></span><Play size={19} fill="currentColor" />
    </button>
    <small className="q-caption">{isGuest() ? 'Гость на 24 часа' : 'Тестовый профиль'} · Используй вымышленные ситуации</small>
  </div>;
}

function Scale({ value, onChange, label }) {
  return <fieldset className="q-scale">
    <legend>{label}</legend>
    <div>{[1,2,3,4,5].map(n => <button key={n} aria-pressed={value === n} onClick={() => onChange(n)}>{n}</button>)}</div>
    <span><small>Спокойно</small><small>Сильное</small></span>
  </fieldset>;
}

export function Thought({ run, note, onNote, keep, toggle, next, back }) {
  const { prompt, example } = themes[run.concern];
  const [before, mark] = useState(run.before);
  const voice = useDictation(text => onNote(appendDictated(note, text)));
  return <div className="q-scene">
    <img className="q-art" src={run.concern === 1 ? sleep : thinking} alt="" />
    <h2 className="q-title"><label htmlFor="first-thought">{prompt}</label></h2>
    <div className="q-paper">
      <DictationField dictation={voice}>
        <textarea id="first-thought" value={note} rows={3} readOnly={voice.busy}
          placeholder={example} onChange={e => onNote(e.target.value)} />
      </DictationField>
    </div>
    <label className="q-consent"><input type="checkbox" checked={keep} onChange={e => toggle(e.target.checked)} />
      Запомнить текст в этой вкладке до записи</label>
    <Scale value={before} label="Какое сейчас напряжение?" onChange={mark} />
    <button className="q-main" disabled={!before || voice.busy} onClick={() => next({ before })}>
      {note.trim() ? 'Разгрузить голову' : 'Продолжить без текста'}<ArrowRight />
    </button>
    <button className="q-link" onClick={back} disabled={voice.busy}>Другая тема</button>
  </div>;
}

export function Pause({ run, next, back }) {
  const [action, choose] = useState(run.action);
  const [after, mark] = useState(run.after);
  const { openPath } = useAppNav();
  return <div className="q-scene">
    <img className="q-art" src={run.concern === 1 ? sleep : wink} alt="" />
    <h2 className="q-title">{themes[run.concern].cue}</h2>
    <p className="q-copy" aria-live="polite">{action ? 'Представь, как сделаешь этот шаг' : 'Выбери маленький шаг'}</p>
    {ideas[run.concern].slice(1).map(text =>
      <button key={text} className="q-option" aria-pressed={action === text} onClick={() => {
        if (action !== text) mark(null);
        choose(text);
      }}>
        {text}{text === action && <Check size={23} strokeWidth={3} />}
      </button>)}
    {action && <>
      <Scale value={after} label="А теперь какое напряжение?" onChange={mark} />
      <button className="q-main" disabled={!after} onClick={() => next({ after, action })}>Сравнить <ArrowRight /></button>
    </>}
    <div className="q-buttons">
      <button className="q-link" onClick={back}>Назад</button>
      <button className="q-link" onClick={() => openPath('yarn')}>Распутать клубок</button>
    </div>
  </div>;
}

export function Score({ run }) {
  return <div className="q-score" aria-label="Напряжение до и после">
    <span>До<b>{run.before}</b></span><ArrowRight size={30} /><span>После<b>{run.after}</b></span>
  </div>;
}

export function Insight({ run, today, next, back }) {
  const { openPath } = useAppNav();
  const night = run.concern === 1;
  const previous = recentDays(readJourney().log, run.day).reverse().find(row =>
    row.day !== run.day && row.before && row.after && row.concern === run.concern);
  if (night && run.resting) return <div className="q-scene">
    <img className="q-art" src={run.day < today ? joy : sleep} alt="" />
    <h2 className="q-title">{run.day < today ? 'Доброе утро!' : 'До утра!'}</h2>
    <p className="q-copy">Вечернее напряжение · {run.before} → {run.after}</p>
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    <button className="q-main" onClick={() => openPath('morning')}>Отметить сон и силы <ArrowRight /></button>
    <button className="q-option" onClick={() => next('insight', { resting:false })}>Продолжить путь</button>
  </div>;
  return <div className="q-scene">
    <img className="q-art" src={night ? sleep : run.before > run.after ? joy : thinking} alt="" />
    <h2 className="q-title">Твоё напряжение</h2>
    <Score run={run} />
    {previous && <small className="q-caption">В прошлый раз · {formatDay(previous.day)} · {previous.before} → {previous.after}</small>}
    <p className="q-copy">{contrast(run.before, run.after)}</p>
    <div className="q-bubble"><b>Мой шаг</b>{run.action}</div>
    <button className="q-main" onClick={() => next('quiz')}>Подобрать тест <ArrowRight /></button>
    <p className="q-caption">5 вопросов · 1 тест из 20</p>
    <button className="q-option" onClick={() => next('record', { focus: null })}>Сразу в дневник <ChevronRight /></button>
    {night && <button className="q-chip" onClick={() => next('insight', { resting:true })}>Отложить до утра</button>}
    <button className="q-link" onClick={back}>Изменить шаг</button>
  </div>;
}
