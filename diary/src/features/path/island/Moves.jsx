import { useRef } from 'react';
import { ArrowDownUp, Bell, BriefcaseBusiness, Check, ChevronRight, Ellipsis, Flame,
  Leaf, MessageCircle, MessagesSquare, Send, Sparkles } from 'lucide-react';

const icons={talk:MessagesSquare,chat:MessageCircle,task:BriefcaseBusiness,news:Bell,alone:Leaf,other:Ellipsis};
const palette=['#ffbe5e','#81e5e6','#bfa6ff','#f4a8ba','#a8e598','#c5ccff'];

function target(board) {
  const b=board.getBoundingClientRect();
  return {x:b.left+b.width*0.60, y:b.top+b.height*0.57, radius:b.width*0.23};
}

// A short tap sends the same spark automatically. A missed throw never answers.
export function Choices({ step, board, engine, choose, expand }) {
  const ghost=useRef(null);
  const drag=useRef(null);
  const moved=useRef(false);
  const setAim=on=>{
    engine.current?.aim(on);
  };
  function down(e,color) {
    if (!e.isPrimary || e.button!==0) return;
    moved.current=false;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    ghost.current.style.setProperty('--gem',color);
  }
  function move(e) {
    const d=drag.current;
    if (e.pointerId!==d?.id) return;
    const {clientX:x,clientY:y}=e;
    if (!moved.current && Math.hypot(x-d.x,y-d.y)<7) return;
    moved.current=true;
    const aim=target(board.current);
    const token=ghost.current;
    token.style.transform='translate('+x+'px,'+y+'px)';
    token.style.opacity=1;
    setAim(Math.hypot(aim.x-x,aim.y-y)<aim.radius);
  }
  function clear() {
    drag.current=null;
    ghost.current.style.opacity=0;
    setAim(false);
  }
  function up(e,id) {
    if (drag.current?.id!==e.pointerId) return;
    const aim=target(board.current);
    const accepted=moved.current && Math.hypot(aim.x-e.clientX,aim.y-e.clientY)<aim.radius;
    clear();
    if (accepted) choose(id);
  }
  return <>
    <div className="camp-choices" data-question={step.id}>
      {step.choices.map(({id,label,color},i)=>{
        const gem=color || palette[i%palette.length];
        const Icon=step.id==='topic'?icons[id]:Sparkles;
        return <button type="button" className="camp-choice" key={id} style={{'--gem':gem}}
          onPointerDown={e=>down(e,gem)} onPointerMove={move} onPointerCancel={clear}
          onPointerUp={e=>up(e,id)} onClick={e=>{ if (!moved.current || !e.detail) { engine.current?.ignite(e.currentTarget,color || gem); choose(id); } }}>
          <span className="camp-gem"><Icon size={step.id==='topic'?19:14}/></span>{label}
        </button>;
      })}
      <span ref={ghost} className="camp-gem camp-ghost" aria-hidden="true"><Flame/></span>
    </div>
    {!!step.more.length && <button className="camp-more" type="button" onClick={expand}>
      {step.id==='feel'?'Другие чувства':'Другие варианты'} <ChevronRight size={16}/>
    </button>}
  </>;
}

export function FlameControl({ min, value, set }) {
  function locate(e) {
    const rect=e.currentTarget.getBoundingClientRect();
    const relative=1-(e.clientY-rect.top)/rect.height;
    set(Math.max(min,Math.min(5,Math.round(min+(5-min)*relative))));
  }
  return <div className="camp-fire-control" aria-hidden="true"
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      locate(e);
    }}
    onPointerMove={e=>{ if(e.currentTarget.hasPointerCapture(e.pointerId)) locate(e); }}>
    <span><ArrowDownUp size={16}/>{value??'?'}</span>
  </div>;
}

export function Heat({step,value,set,choose,then}) {
  const options=step.choices.filter(o=>o.id!=='unknown');
  return <div className="camp-scale">
    <div role="group" aria-label="Сила чувства" className="camp-heat">
      {options.map(o=><button type="button" key={o.id} aria-label={o.label}
        aria-pressed={Number(o.id)===value} data-warm={value!=null && Number(o.id)<=value}
        onClick={()=>set(Number(o.id))}>
        <Flame size={15+Number(o.id)*2} fill="currentColor"/>{o.id}
      </button>)}
    </div>
    <div className="camp-meter-caption">
      <span>{step.id==='now'?'Тогда · '+then+' из 5':'Едва заметно'}</span>
      <span>{value==null?'Очень сильно':options.find(o=>Number(o.id)===value)?.label.split(' · ').at(-1)}</span>
    </div>
    <button className="ui-button ui-button--primary" disabled={value==null} type="button"
      onClick={()=>choose(String(value))}><Check size={18}/>{step.id==='then'?'Так было тогда':'Так чувствую сейчас'}</button>
    <button type="button" className="camp-more" onClick={()=>choose('unknown')}>Трудно оценить</button>
  </div>;
}

// The same choice is available by releasing the lantern in the sky or on the water.
export function Launch({ finish }) {
  const start=useRef(null);
  const move=e=>{
    if (start.current==null) return;
    const d=Math.min(100, Math.max(-100,e.clientY-start.current));
    e.currentTarget.style.setProperty('--lift',d+'px');
    e.currentTarget.dataset.direction=d<-23?'keep':d>23?'letGo':'';
  };
  const cancel=e=>{
    e.currentTarget.style.removeProperty('--lift');
    delete e.currentTarget.dataset.direction;
    start.current=null;
  };
  return <div className="camp-launch" aria-hidden="true"
    onPointerDown={e=>{
      if (!e.isPrimary || e.button!==0) return;
      start.current=e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={move} onPointerCancel={cancel}
    onPointerUp={e=>{
      if (start.current==null) return;
      const d=e.clientY-start.current;
      cancel(e);
      if(Math.abs(d)>23) finish(d<0);
    }}>
    <span><Send size={20}/></span>
  </div>;
}
