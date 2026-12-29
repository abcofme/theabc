import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, ChevronRight, Hammer, House, Lamp, Plus, Rabbit, Sailboat, Sprout, Trash2,
  TreeDeciduous, Undo2, Volume2, VolumeX, Waves } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import { readJourney, setJourney } from '../journey';
import { arrive, buildings, changeIsland, finishMoment } from './progress';
import { inspectMoment, stages } from './questions';
import { campGame } from './play';
import { Choices, FlameControl, Heat, Launch } from './Moves';
import crackle from '../../../assets/island/campfire.mp3';
import './island.css';

const icons = { flowers:Sprout, cabin:House, rabbit:Rabbit, boat:Sailboat, tree:TreeDeciduous };

function Workshop({ state, select }) {
  return <div className="camp-shop">
    <p>За каждый разобранный момент ты получаешь три искры. Их можно потратить на свой остров.</p>
    <strong>У тебя <span>✦</span> {state.sparks}</strong>
    {buildings.map(({id,name,cost,action})=>{
      const owned=state.items.includes(id), shown=owned && !state.hidden.includes(id);
      const Icon=icons[id];
      return <button key={id} type="button" className="camp-row" onClick={()=>select(id)}
        disabled={!owned && state.sparks<cost} data-owned={owned}>
        <Icon size={22} />
        <span>{name}<small>{owned ? (shown ? 'Убрать с острова' : 'Вернуть на остров') : action}</small></span>
        {owned ? (shown ? <Check size={18} /> : <ChevronRight size={18}/>) : <b>✦ {cost}</b>}
      </button>;
    })}
    <small>Остров сохраняется в этом браузере. Каждый новый день у костра добавляет огонёк на берегу.</small>
  </div>;
}

function FireSound() {
  const player=useRef(null);
  const [playing,setPlaying]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const sound=player.current;
    const hide=()=>{ if (document.hidden) sound.pause(); };
    document.addEventListener('visibilitychange',hide);
    return ()=>{ sound.pause(); document.removeEventListener('visibilitychange',hide); };
  },[]);
  function toggle() {
    const sound=player.current;
    if(!sound.paused) { sound.pause(); return; }
    setFailed(false);
    sound.volume=0.69;
    sound.play().catch(e=>{ if(e.name!=='AbortError') setFailed(true); });
  }
  return <>
    <audio ref={player} src={crackle} preload="none" loop onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} />
    <button type="button" className="camp-sound" aria-pressed={playing}
      onClick={toggle} aria-label={playing?'Выключить треск костра':'Включить треск костра'}>
      {playing?<Volume2 size={18}/>:<VolumeX size={18}/>}
    </button>
    {failed && <span className="camp-award" role="status">Звук недоступен</span>}
  </>;
}


function Overview({ moment, edit }) {
  const {rows,answers}=moment;
  const row=key=>rows.find(r=>r.key===key)?.label;
  const then=Number(answers.then), now=Number(answers.now);
  const items=[
    ['event','Что случилось',row('event'),row('topic')+' · '+row('place')],
    ['thought','Первая мысль',row('thought'),row('evidence')],
    ['feel','Чувство',row('sense') || row('feel'),
      then && Number.isFinite(now) ? 'Тогда '+then+'/5   →   сейчас '+now+'/5' : then ? 'Тогда '+then+'/5' : null],
    ['wish','Мне хотелось',row('wish')],
    ['action','Мой выбор',row('action')],
  ];
  return <div className="camp-overview">
    {items.map(([id,title,label,note])=>{
      const content=<><span><small>{title}</small>{label}{note && <em>{note}</em>}</span>
        {edit && <ChevronRight size={16}/>}</>;
      return edit?<button type="button" key={id} onClick={()=>edit(rows.findIndex(r=>r.key===id))}>{content}</button>
        :<div key={id}>{content}</div>;
    })}
  </div>;
}

function Lanterns({ state, remove, close }) {
  const [detail,show]=useState(null);
  const [confirm,ask]=useState(false);
  const moments=state.lanterns.map(inspectMoment);
  return <Modal title="Фонарики дня" onClose={close}>
    {detail===null ? <div className="camp-shop">
      {!moments.length && <p>Разбери один момент сегодняшнего дня у костра. В конце можно оставить его здесь или отпустить по воде.</p>}
      {moments.map(({color,rows},i)=><button type="button" key={i} className="camp-row" onClick={()=>show(i)}>
        <span className="camp-gem" style={{'--gem':color}}><Lamp size={19}/></span>
        <span>{rows[2].label}<small>{rows[0].label} · {rows[1].label}</small></span><ChevronRight size={18}/></button>)}
      <small>Здесь видны только выбранные тобой моменты за сегодня. Они хранятся в этом браузере до первого входа на остров в другой день.</small>
    </div>:<>
      <Overview moment={moments[detail]} />
      {confirm ? <div className="camp-shop">
        <p>Убрать этот фонарик вместе с ответами? Искры останутся.</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={()=>{remove(detail);close();}}>Убрать фонарик</button>
        <button type="button" className="camp-more" onClick={()=>ask(false)}>Отмена</button>
      </div>:<>
        <button type="button" className="camp-more" onClick={()=>show(null)}>Все фонарики</button>
        <button type="button" className="camp-more" onClick={()=>ask(true)}><Trash2 size={16}/>Удалить</button>
      </>}
    </>}
  </Modal>;
}

function promptHint(step,ending) {
  if (ending) return '';
  if (!step) return 'Фонарик вверх — оставить, вниз — отпустить';
  if (step.meter) return 'Веди пальцем по огню или выбери число';
  return 'Нажми на ответ или брось его в костёр';
}

export default function Island({ today, back }) {
  const engine=useRef(null);
  const board=useRef(null);
  const [state,setState]=useState(()=>arrive(readJourney().island,today));
  const [route,setRoute]=useState([]);
  const [ending,end]=useState('');
  const [panel,setPanel]=useState('');
  const [temporary,setTemporary]=useState(false);
  const [heat,setHeat]=useState(null);
  const memories=useMemo(()=>state.lanterns.map(r=>inspectMoment(r).color).reverse().slice(0,6),[state.lanterns]);
  const moment=inspectMoment(route);
  const {step,answers,rows,color}=moment;
  const last=rows.at(-1);
  const stage=step?.stage??6;
  const bands=step ? Math.max(last ? 1:0, stage,answers.feel?3:0):6;
  const level=heat??(Number.isFinite(Number(answers.now))?Number(answers.now):Number(answers.then)||3);
  const feel=rows.find(r=>r.key===(answers.sense?'sense':'feel'))?.label;
  const feelingContext=[feel,Number(answers.then)?answers.then+' из 5':''].filter(Boolean).join(' · ');
  const context=step?.id==='now'||step?.id==='wish' ? feelingContext:last?.label;
  const close=()=>setPanel('');
  const rewind=index=>{
    setHeat(null);
    setRoute(route.slice(0,index));
    close();
  };
  useBackHandler(!!route.length && !ending,()=>setPanel('leave'));

  useEffect(()=>{
    const game=campGame(board.current);
    engine.current=game;
    return ()=>{ game.dispose();engine.current=null; };
  },[]);
  useEffect(()=>{
    engine.current.sync(state,{bands,color,level,ending,memories},Boolean(panel));
  },[state,bands,color,level,ending,panel,memories]);
  useEffect(()=>{
    const saved=setJourney({island:state});
    if(!saved) queueMicrotask(()=>setTemporary(true));
  },[state]);
  useLayoutEffect(()=>{
    board.current.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[step?.id,ending]);

  function select(id) {
    const next=changeIsland(state,id);
    if(next===state) return;
    if(!next.hidden.includes(id)) engine.current.build(id);
    setState(next);
    close();
  }
  function choose(id) {
    engine.current.choose();
    close();
    setHeat(null);
    setRoute([...route,id]);
  }
  function finish(keep) {
    if(step || ending) return;
    setState(finishMoment(state,route,keep));
    end(keep?'keep':'water');
  }
  function reset() {
    end('');
    rewind(0);
  }
  const lampLabel=state.lanterns.length?'Фонарики · '+state.lanterns.length:'Фонарики дня';
  const review=!step && !ending;
  return <section className="camp" data-review={review} style={{'--lantern':color}}>
    <header>
      <h2><ClayText text="У костра" /></h2>
      <button type="button" className="camp-build clay-raised-sm" onClick={()=>setPanel('build')}>
        <Hammer size={17} />Остров <b>✦ {state.sparks}</b>
      </button>
    </header>
    <div className="camp-frame">
      <div className="camp-scene" ref={board} role="group" aria-label="Остров с дневничком у костра"
        data-ending={ending} data-bands={bands} style={{'--heat':0.55+level*0.17}}>
        <canvas aria-hidden="true"/>
        <div className="camp-fallback" aria-hidden="true">
          <i className="camp-flare"/><span className="camp-lamp"><Lamp/></span>
          {state.items.filter(id=>!state.hidden.includes(id)).map(id=>{
            const Icon=icons[id];
            return <span key={id} className={'camp-object camp-object--'+id}><Icon size={20} /></span>;
          })}
        </div>
        <FireSound/>
        <button type="button" className="camp-album" onClick={()=>setPanel('album')}><Lamp size={16}/>{lampLabel}</button>
        {step?.meter && <FlameControl min={step.id==='then'?1:0} value={heat} set={setHeat}/>}
        {review && <Launch finish={finish}/>}
        <span className="camp-hint">{promptHint(step,ending)}</span>
      </div>
      <i className="camp-spark" aria-hidden="true"/>
    </div>
    {temporary && <small role="status">Браузер не сохранил остров. Он останется до закрытия страницы.</small>}
    {step && <>
      <div className="camp-track">
        <button className="camp-back" type="button" disabled={!last} onClick={()=>rewind(-1)} aria-label="Предыдущий вопрос"><Undo2 size={18}/></button>
        <div className="camp-stages" aria-label={stages[stage]}>{stages.map((s,i)=><i key={s} data-lit={i<=stage}/>)}</div>
        <span>{stages[stage]}</span>
      </div>
      <div className="camp-speech" aria-live="polite" aria-atomic="true">
        {context && <small>{context}</small>}
        <h3>{step.question}</h3>
      </div>
      {step.meter ? <Heat step={step} then={answers.then} value={heat} set={setHeat} choose={choose}/> :
        <Choices key={step.id} step={step} board={board} engine={engine} choose={choose} expand={()=>setPanel('more')}/>}
    </>}
    {review && <>
      <h3 aria-live="polite">Что прояснилось за разговор</h3>
      <Overview moment={moment} edit={rewind}/>
      <div className="camp-end-actions">
        <button type="button" className="ui-button ui-button--primary" onClick={()=>finish(true)}><ArrowUp size={18}/>Оставить</button>
        <button type="button" className="ui-button ui-button--secondary" onClick={()=>finish(false)}><Waves size={18}/>Отпустить</button>
      </div>
      <small className="ui-secondary">Оставить — сохранить ответы в фонариках дня в этом браузере. Отпустить — закончить без сохранения. Оба варианта дают 3 искры.</small>
      <button type="button" className="camp-more" onClick={()=>rewind(-1)}><Undo2 size={16}/>Последний вопрос</button>
    </>}
    {ending && <div className="camp-finish">
      <strong role="status">+3 ✦</strong>
      <h3>{ending==='keep'?'Фонарик зажёгся на острове':'Фонарик уплыл'}</h3>
      <p>{ending==='keep'?'Свой разбор можно посмотреть в фонариках дня.':'Ответы не сохранились. Искры остались у тебя.'}</p>
      <button type="button" className="ui-button ui-button--primary" onClick={reset}><Plus size={19}/>Ещё один момент дня</button>
      <button type="button" className="camp-more" onClick={back}>Завершить</button>
    </div>}
    {panel==='album' && <Lanterns state={state} close={close} remove={index=>setState({...state,lanterns:state.lanterns.filter((_,i)=>i!==index)})}/>}
    {panel==='build' && <Modal title="Обустрой остров" onClose={close}>
      <Workshop state={state} select={select} />
    </Modal>}
    {panel==='more' && <Modal title={step.question} onClose={close}>
      <div className="camp-shop">{step.more.map(c=><button type="button" className="camp-row" key={c.id} onClick={()=>choose(c.id)}>
        {c.label}<ChevronRight size={16}/></button>)}</div>
    </Modal>}
    {panel==='leave' && <Modal title="Закончить разбор?" onClose={close} footer={<>
      <button type="button" className="ui-button ui-button--primary" onClick={close}>Продолжить</button>
      <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без сохранения</button>
    </>}><p>Ответы об этом моменте исчезнут. Остальные фонарики и постройки останутся.</p></Modal>}
  </section>;
}
