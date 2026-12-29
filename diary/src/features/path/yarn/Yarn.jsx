import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Flame, Heart, Plus, Trash2, Undo2 } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import { readJourney, setJourney } from '../journey';
import { inspectMoment, stages } from '../island/questions';
import { heartsForDay, pattern, threads } from './thread';
import { makePlayer } from './player';
import MomentSummary from '../MomentSummary';
import { stitches } from './stitches';
import './yarn.css';

function Loop({ color }) {
  return <svg viewBox="0 0 34 24" className="yarn-loop" aria-hidden="true">
    <path d="M1 17C12 18 26 10 20 4C13 -2 5 17 20 19Q26 20 32 12"
      fill="none" stroke={color} strokeLinecap="round" strokeWidth="4.3"/>
  </svg>;
}

function ThreadChoices({ route, step, player, choose, more }) {
  const grip=useRef(null);
  const options=threads(step).slice(0,step.choices.length);
  const full=options.some(c=>c.label.length>30);
  function down(e,id) {
    if(!e.isPrimary || e.button!==0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current={pointer:e.pointerId,x:e.clientX,preview:pattern([...route,id]),moved:false};
  }
  function move(e) {
    const g=grip.current;
    if(g?.pointer!==e.pointerId) return;
    const dx=e.clientX-g.x;
    if(!g.moved && Math.abs(dx)<7) return;
    g.moved=true;
    const fraction=Math.min(1,Math.abs(dx)/62);
    e.currentTarget.style.setProperty('--shift', Math.sign(dx)*fraction*23+'px');
    player.current.set(g.preview,fraction*.82);
  }
  function release(e,id) {
    const g=grip.current;
    if(g?.pointer!==e.pointerId) return;
    g.pointer=null;
    e.currentTarget.style.removeProperty('--shift');
    if(!g.moved)return;
    if(id!=null && Math.abs(e.clientX-g.x)>=40) choose(id);
    else player.current.set(pattern(route));
  }

  return <>
    <div className="yarn-choices" data-full={full}>
      {options.map(({id,color,label})=><button type="button" className="yarn-option" key={id}
        aria-label={label} onPointerDown={e=>down(e,id)} onPointerMove={move}
        onPointerUp={e=>release(e,id)} onPointerCancel={e=>release(e)} onLostPointerCapture={e=>release(e)}
        onClick={e=>{ if (!grip.current?.moved || !e.detail) choose(id); }}>
        <Loop color={color} />
        {step.meter && id!=='unknown' ? label.split(' · ').at(-1) : label}
      </button>)}
    </div>
    {!!step.more.length && <button className="yarn-link" type="button" onClick={more}>
      {step.id==='feel'?'Другие чувства':'Другие варианты'} <ChevronRight size={16}/>
    </button>}
  </>;
}

function MiniHeart({ path }) {
  const rows=pattern(path);
  return <svg className="yarn-mini" viewBox="0 0 170 150" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5.6" aria-hidden="true">
    {rows.map(({from,to,color})=>{
      const row=stitches.slice(Math.ceil(from*stitches.length),Math.ceil(to*stitches.length));
      const d=row.map(([x,y])=>'M'+Math.round(82+x*100)+' '+Math.round(68-y*100)+'l3 9 3 -9').join(' ');
      return <path key={from} d={d} stroke={color}/>;
    })}
  </svg>;
}

function Album({ hearts, remove, close }) {
  const [detail,show]=useState(null);
  const [confirm,ask]=useState(false);
  return <Modal title="Сердечки дня" onClose={close}>
    {detail===null ? <div className="yarn-list">{hearts.map((path,i)=>{
      const {rows}=inspectMoment(path);
      return <button type="button" className="yarn-option" key={i} onClick={()=>show(i)}>
        <MiniHeart path={path} /><span>{rows[2].label}<small>{rows[0].label} · {rows[1].label}</small></span><ChevronRight size={17}/>
      </button>;
    })}</div> : <>
      <MiniHeart path={hearts[detail]} />
      <MomentSummary className="yarn-recap" moment={inspectMoment(hearts[detail])} />
      {confirm ? <div className="yarn-list">
        <p>Удалить это сердечко вместе с ответами?</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={()=>{remove(detail);close();}}>Удалить</button>
        <button type="button" className="yarn-link" onClick={()=>ask(false)}>Отмена</button>
      </div> : <>
        <button className="yarn-link" type="button" onClick={()=>show(null)}>Ко всем сердечкам</button>
        <button className="yarn-link" type="button" onClick={()=>ask(true)}><Trash2 size={16}/>Удалить</button>
      </>}
    </>}
  </Modal>;
}

export default function Yarn({ today, back, island }) {
  const [route,setRoute]=useState([]);
  const [panel,setPanel]=useState(null);
  const [hearts,setHearts]=useState(()=>heartsForDay(readJourney().yarn,today));
  const [temporary,setTemporary]=useState(false);
  const [kept,setKept]=useState(false);
  const stage=useRef(null);
  const player=useRef(null);
  const rows=useMemo(()=>pattern(route),[route]);
  const moment=inspectMoment(route);
  const {step}=moment;
  const close=()=>setPanel(null);
  const last=moment.rows.at(-1);
  const percent=Math.round((rows.at(-1)?.to ?? 0)*100);
  const leave=()=>setPanel('leave');
  useBackHandler(!!last && !kept,leave);

  useEffect(()=>{
    const saved=readJourney().yarn;
    if(saved && saved.day!==today) setJourney({yarn:null});
  },[today]);
  useLayoutEffect(()=>{
    const engine=makePlayer(stage.current);
    player.current=engine;
    return ()=>{engine.dispose();player.current=null;};
  },[]);
  useLayoutEffect(()=>{
    player.current.set(rows);
  },[rows]);
  useLayoutEffect(()=>{
    stage.current.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[rows,kept]);
  useLayoutEffect(()=>{player.current.pause(!!panel);},[panel]);

  function choose(id) {
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
    setRoute([...route,id]);
    close();
  }
  function updateHearts(next) {
    const saved=setJourney({yarn:{day:today,hearts:next}});
    setTemporary(!saved);
    setHearts(next);
  }
  const rewind=i=>setRoute(route.slice(0,i));
  const again=()=>{setKept(false);setRoute([]);};

  return <section className="yarn">
    <header>
      <h2><ClayText text="Клубок" /></h2>
      {!last && hearts.length>0 && <button type="button" className="yarn-pill" aria-label="Сердечки дня" onClick={()=>setPanel('album')}>
        <Heart size={16} fill="#fa8186" color="#fa8186"/>{hearts.length}
      </button>}
      {!last && <button type="button" className="yarn-pill" onClick={island}>
        <Flame size={18} fill="#ffb452" color="#ff8d48"/>У костра<ChevronRight size={15}/>
      </button>}
      {last && !kept && <button type="button" className="yarn-pill" onClick={()=>rewind(-1)}><Undo2 size={17}/>На шаг назад</button>}
    </header>
    <div className="yarn-stage" ref={stage} role="img" aria-label={'Клубок распутан на '+percent+'%'}>
      <canvas aria-hidden="true"/><canvas aria-hidden="true"/>
    </div>
    {step ? <>
      <div className="yarn-meter">
        <span>{stages[step.stage]}</span><div><i style={{width:percent+'%'}}/></div><b>{percent}%</b>
      </div>
      <div className="yarn-question" aria-live="polite" aria-atomic="true">
        {last && <span>{last.label}</span>}
        <h3>{step.question}</h3>
      </div>
      <ThreadChoices key={step.id} step={step} route={route} player={player} choose={choose} more={()=>setPanel('more')} />
      {!last && <p className="yarn-hint">Нажми на ответ или потяни его вбок, чтобы распутать клубок.</p>}
    </> : <>
      <h3 role="status">{kept ? 'Сердечко сохранено' : 'Клубок распутан'}</h3>
      <MomentSummary className="yarn-recap" moment={moment} edit={kept?null:rewind} />
      {kept ? <>
        {temporary && <p className="yarn-hint">Браузер заблокировал сохранение. Сердечко доступно до перезагрузки.</p>}
        <button type="button" className="ui-button ui-button--primary" onClick={again}><Plus size={18}/>Ещё один момент</button>
        <button className="yarn-link" type="button" onClick={back}><Check size={18}/>Готово</button>
      </> : <>
        <button type="button" className="ui-button ui-button--primary" onClick={()=>{updateHearts([...hearts,route]);setKept(true);}}>
          <Heart size={19}/>Сохранить сердечко
        </button>
        <p className="yarn-hint">Ответы останутся в этом браузере до первого входа в «Клубок» в другой день.</p>
        <button type="button" className="yarn-link" onClick={back}>Завершить без сохранения</button>
      </>}
    </>}
    {panel==='album' && <Album hearts={hearts} remove={index=>updateHearts(hearts.filter((_,i)=>i!==index))} close={close} />}
    {panel==='more' && <Modal title={step.question} onClose={close}>
      <div className="yarn-list">{threads(step).slice(step.choices.length).map(c=>
        <button type="button" key={c.id} className="yarn-option" onClick={()=>choose(c.id)}><Loop color={c.color}/>{c.label}</button>)}</div>
    </Modal>}
    {panel==='leave' && <Modal title="Закончить разбор?" onClose={close} footer={<>
      <button type="button" className="ui-button ui-button--primary" onClick={close}>Продолжить</button>
      <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без сохранения</button>
    </>}><p>Ответы об этом моменте исчезнут. Сохранённые сердечки останутся.</p></Modal>}
  </section>;
}
