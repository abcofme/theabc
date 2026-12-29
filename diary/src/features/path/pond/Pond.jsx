import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { Undo2, RotateCcw, NotebookPen, Sparkles } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import { currentUser } from '../../../utils/platform';
import DictationField from '../../diary/DictationField';
import { appendDictated, useDictation } from '../../diary/useDictation';
import { entryDraftKey, readDraft, saveDraft } from '../../diary/drafts';
import frog from '../../../assets/pond/frog.webp';
import { pondDraft, reflection } from './reflection';
import { play } from './play';
import './pond.css';

const start = { path:[], score:0, busy:false, free:false, streak:0 };
function advance(state, event) {
  switch(event.type) {
    case 'score': return { ...state, score:state.score+event.points };
    case 'busy': return { ...state, busy:event.value };
    case 'land': return state.free ? state : { ...state, path:[...state.path,event.id] };
    case 'free': return { ...state, free:!state.free, streak:0 };
    case 'streak': return { ...state, streak:event.value };
    case 'back': return { ...state, path:state.path.slice(0,-1) };
    case 'again': return { ...start, score:state.score };
    default: return state;
  }
}

function Burst({ name, value }) {
  return <div className={name + ' pond-burst'} aria-hidden="true">
    <i /><b>+{value}</b>
    {Array.from({ length:10 }, (_,i) => <span key={i} style={{ '--a':36*i+'deg' }} />)}
  </div>;
}

function Board({ game, dispatch, labels }) {
  const ref = useRef(null);
  useEffect(() => play(ref.current, {
    busy: value=>dispatch({ type:'busy',value }),
    land: id=>dispatch({ type:'land',id }),
    score: points=>dispatch({ type:'score',points }),
    streak: value=>dispatch({ type:'streak',value }),
  }), [dispatch]);
  return <div className="pond-board" data-free={game.free} ref={ref} role="group" aria-label="Прыжки по кувшинкам">
    <canvas className="pond-bg" aria-hidden="true" />
    <div className="pond-lantern" aria-hidden="true" />
    <canvas className="pond-gl" aria-hidden="true" />
    <div className="pond-home" />
    <img className="pond-player" src={frog} alt="" draggable="false" />
    <div className="pond-launch" aria-hidden="true" />
    <svg className="pond-guide" viewBox="0 0 10 11.6" aria-hidden="true"><path className="pond-arc" /></svg>
    <div className="pond-score" aria-label={'Собрано огоньков — '+game.score}><i /><b key={game.score}>{game.score}</b></div>
    {game.free && game.streak>0 && <div className="pond-route">Подряд · {game.streak}</div>}
    {!game.free && <div className="pond-route" aria-label={'Прыжок '+(game.path.length+1)+' из 4'}>
      {[0,1,2,3].map(i=><i key={i} data-glow={i<=game.path.length} />)}
    </div>}
    {[0,1,2].map(i=><button type="button" className="pond-leaf" key={i}
      aria-label={game.free ? ['Левая кувшинка','Средняя кувшинка','Правая кувшинка'][i] : labels[i]}>
      {!game.free && <span>{labels[i]}</span>}
    </button>)}
    <button type="button" className="pond-fly" aria-label="Поймать светлячка"><i /></button>
    <Burst name="pond-splash" value={1} />
    <Burst name="pond-catch" value={3} />
  </div>;
}

export default function Pond({ go,today,back }) {
  const [game,dispatch]=useReducer(advance,start);
  const [note,setNote]=useState('');
  const [error,setError]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const dictation=useDictation(text=>setNote(old=>appendDictated(old,text)));
  useBackHandler(Boolean(note.trim()) || dictation.busy, ()=>setLeaving(true));
  const top = useRef(null);
  const current=reflection(game.path);
  const complete=game.path.length===4;
  const recap=complete && !game.free;
  useLayoutEffect(()=>{
    top.current.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[recap]);
  function draft() {
    const key=entryDraftKey(today);
    const owner=currentUser()?.id || 'current';
    const text=pondDraft(readDraft(owner,key),note,recap ? current : undefined);
    if (!saveDraft(owner,key,text)) { setError(true); return; }
    go({ tab:'diary', date:today, compose:true, freshDraft:true });
  }
  const hint = game.free ? 'Прыгай на золотые листья подряд и лови светлячков' : [
    'Нажми на кувшинку или проведи к ней от лягушонка',
    'Коснись светлячка, чтобы собрать три огонька',
    'Можно подумать вслух и прыгнуть, когда захочется',
    'Выбери то, что хочется попробовать',
  ][game.path.length];
  const undo=<button type="button" className="pond-undo" aria-label="Отменить последний прыжок" disabled={game.busy}
    onClick={()=>dispatch({ type:'back' })}><Undo2 size={20} /></button>;
  return <section className="pond-shell" ref={top}>
    <header>
      <h2><ClayText text="Выговориться" /></h2>
      <button type="button" disabled={game.busy} className="pond-toggle" onClick={()=>dispatch({ type:'free' })}>
        {game.free ? (complete ? 'К итогу' : 'К вопросам') : (recap ? 'Ещё поиграть' : 'Просто играть')}
      </button>
    </header>
    {recap ? <section className="pond-recap ui-card" aria-live="polite">
      <div className="pond-finish">
        <img src={frog} alt="" width="68" height="68" />
        <div><h3>Мой день</h3><span><Sparkles size={16}/> Огоньков собрано · {game.score}</span></div>
        {undo}
      </div>
      <p>{current.story}</p>
      <div className="pond-next"><strong>Что я попробую</strong><p>{current.action}</p></div>
    </section> : <>
      <div className="pond-prompt">
        {game.path.length>0 && !game.free && undo}
        <h3 aria-live="polite">{game.free ? 'Куда прыгнем дальше?' : current.question}</h3>
      </div>
      <Board game={game} dispatch={dispatch} labels={current.labels} />
      <p className="pond-tip">{hint}</p>
    </>}
    <div className="pond-note" data-compact={!note && !recap && !dictation.busy}>
      <DictationField dictation={dictation}>
        <textarea className="ui-input" aria-label="Своими словами" rows={note || recap ? 3 : 1}
          placeholder={recap ? 'Что ещё хочется добавить?' : 'Как прошёл день?'}
          value={note} onChange={e=>setNote(e.target.value)} readOnly={dictation.busy} />
      </DictationField>
    </div>
    {error && <p role="alert">Не удалось открыть черновик. Скопируй текст перед выходом.</p>}
    {(recap || !!note.trim()) && <button type="button" className="ui-button ui-button--primary"
      disabled={dictation.busy || game.busy} onClick={draft}><NotebookPen size={19} />
      {recap ? 'В черновик дневника' : 'В дневник только мои слова'}
    </button>}
    {recap && <button type="button" className="ui-button ui-button--quiet" onClick={()=>dispatch({ type:'again' })}>
      <RotateCcw size={17} /> Разобрать ещё один момент
    </button>}
    {leaving && <Modal title="Выйти из игры?" onClose={()=>setLeaving(false)} footer={<>
      <button type="button" className="ui-button ui-button--primary" onClick={()=>setLeaving(false)}>Остаться в игре</button>
      <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без сохранения</button>
    </>}>
      <p>{dictation.busy ? 'Диктовка ещё не завершена.' : 'Твои слова пока только в игре. Их можно перенести в черновик дневника.'}</p>
    </Modal>}
  </section>;
}
