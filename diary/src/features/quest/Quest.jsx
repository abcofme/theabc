import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, LayoutGrid, X } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import { useBackHandler } from '../../navigation/backStack';
import { currentUser, isGuest } from '../../utils/platform';
import { readJourney, recordDay, setJourney } from '../path/journey';
import { levels, newRun, noteKey, readNote, resumeRun, writeNote } from './route';
import { Start, Thought, Pause, Insight } from './Scenes';
import { Finish } from './Finish';
import Quiz from './Quiz.jsx';
import Record from './Record.jsx';
import book from '../../assets/logo.webp';
import fire from '../../assets/ember/still.webp';
import yarn from '../../assets/yarn/play.webp';
import sleep from '../../assets/intro/topic-rest.webp';
import friends from '../../assets/intro/topic-relationships.webp';
import diary from '../../assets/navigation/diary-clay.webp';
import './quest.css';

function Menu({ close, today, restart, stage }) {
  const { openPath, navigate } = useAppNav();
  const options = [
    [diary, 'Мой дневник', () => navigate({ tab:'diary', date:today, freshDraft:true })],
    [fire, 'Моя неделя', () => navigate({ tab:'diary', date:today, weekPage:'week' })],
    [yarn, 'Клубок и костёр', () => openPath('yarn')],
    [sleep, 'Сон и состояние', () => openPath('track')],
    [friends, 'Друзья и карточки', () => navigate({ tab:'profile', section:'friends' })],
  ];
  return <div className="q-scene q-menu">
    <h2 className="q-title">Азбука Я</h2>
    <button className="q-main" onClick={close}>Продолжить путь</button>
    {options.map(([image, label, action]) =>
      <button key={label} className="q-option" onClick={() => { close(); action(); }}>
        <img src={image} alt="" />{label}<ChevronRight />
      </button>)}
    <div className="q-buttons">
      <button className="q-link" onClick={() => navigate({ tab:'profile' })}>Профиль</button>
      <button className="q-link" onClick={() => { close(); openPath('plan'); }}>Все 18 пунктов</button>
    </div>
    {stage !== 'start' && <button className="q-link" onClick={restart}>Начать с новой мысли</button>}
    <small className="q-caption">{isGuest() ? 'Гость на 24 часа. ' : ''}Вымышленные ситуации. Ответы ИИ и покупки в демо.</small>
  </div>;
}

export default function Quest({ today, covered, draft, setDraft }) {
  const [run, setRun] = useState(() => resumeRun(readJourney().quest));
  const owner = currentUser()?.id;
  const key = noteKey(owner, run.runId);
  const activeRun = useRef(run.runId);
  const [restored] = useState(() => readNote(key));
  const note = draft?.key === key ? draft.text : restored;
  const [keep, allow] = useState(draft?.key === key ? draft.keep : Boolean(restored));
  const [lost, warn] = useState(false);
  const [menu, showMenu] = useState(false);
  const { stage } = run;
  const level = levels[stage];
  const screen = useRef(null);
  const updateText = (text, save = keep) => {
    if (activeRun.current !== run.runId || currentUser()?.id !== owner) return;
    setDraft({ key, text, keep:save });
    warn(!writeNote(key, save ? text : ''));
  };
  const next = (stage, changes = {}, journey = {}) => {
    const quest = { ...run, ...changes, stage };
    if (currentUser()?.id !== owner || !screen.current || activeRun.current !== run.runId) return;
    setJourney({ ...journey, quest });
    setRun(quest);
    window.Telegram.WebApp.HapticFeedback?.selectionChanged();
  };
  const restart = () => {
    if (note.trim() && !window.confirm('Начать заново и убрать текст из этой вкладки? Сохранённые записи останутся.')) return;
    if (run.stage === 'return' && !window.confirm('Отложить текущее задание и начать новый путь? Запись останется в дневнике.')) return;
    updateText('', false);
    allow(false);
    const quest = newRun();
    activeRun.current = quest.runId;
    setDraft({ key:noteKey(owner, quest.runId), text:'', keep:false });
    setJourney({ quest, ...(run.stage === 'return' ? { task:null } : {}) });
    setRun(quest);
    showMenu(false);
  };
  const back = () => {
    if (menu) showMenu(false);
    else if (stage === 'thought') next('start');
    else if (stage === 'pause') next('thought');
    else if (stage === 'insight' && run.resting) next('insight', { resting:false });
    else if (stage === 'insight') next('pause');
    else if (stage === 'quiz') next('insight');
    else if (stage === 'record' && !run.entryId) next(run.focus ? 'quiz' : 'insight');
    else showMenu(true);
  };
  useBackHandler(stage !== 'start', back, { keepLayout: true });
  useBackHandler(menu, () => showMenu(false), { keepLayout: true });
  useLayoutEffect(() => {
    screen.current?.scrollTo(0,0);
  }, [menu, stage, run.entryId, run.resting]);
  const settle = ({ action, after }) => {
    const { before, concern } = run;
    recordDay(today, { before, after, concern, lastMark:'after', ...(concern === 1 ? { night:true } : {}) });
    next('insight', { action, after, day:today }, { before, after, concern, topic:null, testId:null, goal:action });
  };
  const saved = entryId => {
    updateText('', false);
    next('record', { entryId });
  };
  return <main className="quest" ref={screen} inert={covered} aria-label="Мой путь">
    <div className="q-frame" data-menu={menu}>
      <header className="q-bar">
        {level && !menu ? <div className="q-chapter" aria-label={'Этап ' + level + ' из 5'}>
          <img src={fire} alt="" />
          {[1,2,3,4,5].map(i => <i key={i} data-lit={level > i} data-current={level === i} />)}
          <strong>{level} / 5</strong>
        </div> : <div className="q-logo"><img src={book} alt="" />Азбука Я</div>}
        <button className="q-round" onClick={() => showMenu(!menu)}>{menu ? <><X size={20} />Закрыть</> : <><LayoutGrid size={18} />Меню</>}</button>
      </header>
      {lost && <p className="q-caption" role="alert">Текст доступен до обновления страницы.</p>}
      {menu && <Menu close={() => showMenu(false)} today={today} restart={restart} stage={stage} />}
      <>
        {stage === 'start' && <Start choose={concern => next('thought', { concern, action:null, after:null, focus:null })} />}
        {stage === 'thought' && <Thought run={run} note={note} onNote={updateText} keep={keep}
          toggle={value => { allow(value); updateText(note, value); }} next={fields => next('pause',fields)} back={back} />}
        {stage === 'pause' && <Pause run={run} next={settle} back={back} />}
        {stage === 'insight' && <Insight run={run} today={today} next={next} back={back} />}
        {stage === 'quiz' && <Quiz runId={run.runId} concern={run.concern} onBack={back}
          onQuestion={({testId,question}) => next('record', { focus:{ test_id:testId, question } })} />}
        {stage === 'record' && <Record {...run} today={today} note={note} onNote={updateText}
          onSaved={saved} onBack={back} onDone={() => next('step')} />}
        {['step','return','week'].includes(stage) &&
          <Finish key={stage} run={run} today={today} next={next} restart={restart} />}
      </>
    </div>
  </main>;
}
