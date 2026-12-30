import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, RotateCcw, Star, Undo2, X } from 'lucide-react';
import { crossings, makeKnot, moveKnot, solution } from './knots';
import { award } from './weave';
import { createView } from './knotView';

const cues=[
  'Перетаскивай клубочки в пустые кольца. Убери все пересечения, чтобы открыть вопрос.',
  'Пока распутываешь нити, вспомни, где и с кем это было.',
  'Что первым промелькнуло в голове в тот момент?',
  'Прислушайся к себе. Какие чувства ты помнишь?',
  'Что было для тебя важнее всего в тот момент?',
  'Остался один узел. Подумай, что хочется сделать дальше.',
];
const position=({x,y})=>({left:x/360*100+'%',top:y/276*100+'%'});
const buzz=()=>window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
const turn=n=>n===1?'ход':n<5?'хода':'ходов';

function Hint({from,to}) {
  const mx=(from.x+to.x)/2, my=(from.y+to.y)/2;
  const dx=mx+(180-mx)*.44, dy=my+(138-my)*.44;
  const angle=Math.atan2(to.y-dy,to.x-dx);
  const x=to.x-Math.cos(angle)*24, y=to.y-Math.sin(angle)*24;
  return <svg viewBox="0 0 360 276" className="knot-guide" aria-hidden="true">
    <path d={'M'+from.x+' '+from.y+' Q'+dx+' '+dy+' '+x+' '+y} strokeDasharray="3 8"/>
    <path d="M-9 -7L0 0L-9 7" transform={'translate('+x+' '+y+') rotate('+angle*180/Math.PI+')'}/>
  </svg>;
}

export default function KnotBoard({level, seed, colors, replay, onSolved, threaded, result, children}) {
  const [history,save]=useState(()=>[result?.knot ?? makeKnot(level,seed)]);
  const [selected,select]=useState(-1);
  const [drag,setDrag]=useState(null);
  const [showHint,suggest]=useState(false);
  const [notice,tell]=useState('');
  const grip=useRef(null);
  const root=useRef(null);
  const view=useRef(null);
  const knot=history.at(-1), moves=result?.moves ?? history.length-1;
  const {slots,ends,fixed}=knot;
  const open=slots.map((_,i)=>i).filter(i=>!ends.includes(i) && !fixed.includes(i));
  const count=crossings(knot).length;
  const solved=count===0;
  const initial=history[0];
  // При правке ответа возвращаем распутанную нить вместе с её цветом.
  const strand=threaded && solved ? result?.strand ?? ends.findIndex((p,i)=>p!==history.at(-2)?.ends[i]) : undefined;
  const goal=useMemo(()=>result?.goal ?? solution(initial).length,[initial,result]);
  const stars=award(moves+(solved?0:1),goal);
  const hint=showHint ? solution(knot)[0] : null;
  const win=useRef(onSolved);
  useLayoutEffect(()=>{win.current=onSolved;},[onSolved]);
  useEffect(()=>{
    if(!solved || result)return;
    const score={stars,moves,goal};
    if(threaded) {
      win.current({...score,knot,strand});
      return;
    }
    const timer=setTimeout(()=>win.current(score),950);
    return ()=>clearTimeout(timer);
  },[solved,stars,moves,goal,result,threaded,knot,strand]);

  useLayoutEffect(()=>{
    const engine=createView(root.current);
    view.current=engine;
    return ()=>engine.dispose();
  },[]);
  useLayoutEffect(()=>{
    view.current.render({slots,fixed:fixed.map(i=>slots[i]),colors,
      tips:ends.map((end,i)=>drag?.thread===i?drag.point:slots[end]),
      lift:drag?.thread??selected,hover:drag?.hover??-1,solved,strand});
  },[slots,fixed,ends,colors,selected,drag,solved,strand]);

  function clear() {
    grip.current=null;
    select(-1);
    setDrag(null);
    suggest(false);
    tell('');
  }
  function place(thread,slot) {
    const next=moveKnot(knot,thread,slot);
    if(next===knot || solved)return;
    clear();
    save([...history,next]);
    if(crossings(next).length)buzz();
    else window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
  }
  function down(e,thread) {
    if(!e.isPrimary || e.button!==0 || solved || grip.current?.down)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,thread,down:true,moved:false};
    tell('');
  }
  function locate(e) {
    const r=root.current.getBoundingClientRect();
    const x=(e.clientX-r.left)*360/r.width, y=(e.clientY-r.top)*276/r.height;
    const point={x:Math.min(338,Math.max(22,x)),y:Math.min(254,Math.max(22,y))};
    // Соседние кольца могут оказаться в пределах одного касания.
    let hover=-1, radius=36;
    for(const i of open) {
      const distance=Math.hypot(x-slots[i].x,y-slots[i].y);
      if(distance<radius) { hover=i;radius=distance; }
    }
    return {thread:grip.current.thread,point,hover};
  }
  function move(e) {
    const g=grip.current;
    if(!g?.down || g.pointer!==e.pointerId)return;
    if(!g.moved && Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;
    g.moved=true;
    const next=locate(e);
    if(next.hover!==-1 && g.hover!==next.hover)buzz();
    g.hover=next.hover;
    setDrag(next);
  }
  function release(e,cancel=false) {
    const g=grip.current;
    if(!g?.down || g.pointer!==e.pointerId)return;
    g.down=false;
    setDrag(null);
    if(cancel || !g.moved)return;
    const {hover}=locate(e);
    if(hover<0) {
      select(g.thread);
      tell('Сюда нельзя. Поставь клубочек в пустое золотое кольцо.');
    } else place(g.thread,hover);
  }
  function pick(e,i) {
    if(solved || (e.detail && (!grip.current || grip.current.moved)))return;
    select(selected===i?-1:i);
    tell('');
    buzz();
  }
  const active=drag?.thread??selected;
  const tangled=!solved && moves>0 && count>=crossings(history[moves-1]).length;
  const cue=tangled?'Иногда нужно пересечь нити, чтобы освободить нужное кольцо.':replay?'Распутай нити за '+goal+' '+turn(goal)+'. Лучший результат сохранится.':cues[level];
  const help=notice || (hint?'Перемести клубочек по стрелке.':
    active!==-1?'Выбери пустое кольцо для этой нити.':
    threaded ? 'Перетяни клубочек в кольцо, чтобы нити не пересекались' : cue);

  return <div className="knot-game">
    {!threaded && <div className="knot-stats" aria-live="polite">
      <span><X size={16}/>Пересечений <b>{count}</b></span>
      <span>Ходов <b>{moves}</b></span>
      <span className="knot-goal" aria-label={'Три звезды за '+goal+' '+turn(goal)}>
        {[1,2,3].map(n=><Star key={n} size={15} fill={stars>=n?'#ffcd56':'none'} />)}
        <b>{goal} {turn(goal)}</b>
      </span>
    </div>}
    <div ref={root} className="knot-board" role="group" aria-label="Распутай нити" data-solved={solved}>
      <canvas aria-hidden="true"/><canvas aria-hidden="true"/>
      <svg viewBox="0 0 360 276" className="knot-sky" aria-hidden="true">
        {[[33,35,6],[59,21,2],[315,33,5],[337,51,2],[31,227,2],[47,245,6],[327,238,5],[307,255,2]].map(([x,y,r])=>
          <path key={x} transform={'translate('+x+' '+y+') scale('+r+')'} d="M0 -1Q.1 -.13 .85 0Q.1 .13 0 1Q-.1 .13 -.85 0Q-.1 -.13 0 -1" />)}
      </svg>
      {hint && !drag && <Hint from={slots[ends[hint.thread]]} to={slots[hint.slot]}/>}
      {!(threaded && solved) && <>{fixed.map(slot=><span key={slot} className="knot-anchor" aria-hidden="true" style={position(slots[slot])}
        onPointerDown={()=>tell('Пуговицы пришиты. Двигай клубочки на другом конце нити.')}/>)}
      {ends.map((slot,i)=><button type="button" className="knot-ball" key={i} style={position(slots[slot])}
        aria-label={'Клубочек '+(i+1)} aria-pressed={active===i} disabled={solved}
        data-thread={i} data-hint={!drag && hint?.thread===i} data-active={!drag && selected===i}
        onPointerDown={e=>down(e,i)} onPointerMove={move} onPointerUp={e=>release(e)}
        onPointerCancel={e=>release(e,true)} onLostPointerCapture={e=>release(e,true)}
        onClick={e=>pick(e,i)}/>)}
      {open.map(slot=><button key={slot} type="button" className="knot-hole" data-slot={slot}
        data-hint={!drag && hint?.slot===slot} data-active={active!==-1} aria-label={'Свободное кольцо '+(slot+1)}
        style={position(slots[slot])} disabled={solved}
        onClick={()=>selected<0 ? tell('Сначала выбери клубочек, затем нажми на кольцо.') : place(selected,slot)}/>)}
      </>}
      {solved && threaded && children}
      {solved && !threaded && <div className="knot-win" role="status">
        <div>{Array.from({length:stars},(_,i)=><Star key={i} fill="#ffca42" stroke="#fff1ae" size={35}/>)}</div>
        Узел распутан!
      </div>}
    </div>
    {!(threaded && solved) && <>
    <p className="yarn-hint" role="status">{solved?(replay?'Узел пройден!':'Теперь выбери свой ответ.'):help}</p>
    <div className="knot-tools">
      <button type="button" className="yarn-option" disabled={!moves || solved} onClick={()=>{clear();save(history.slice(0,-1));}}><Undo2/>Отменить</button>
      <button type="button" className="yarn-option" disabled={!moves || solved} onClick={()=>{clear();save([initial]);}}><RotateCcw/>Заново</button>
      <button type="button" className="yarn-option" aria-pressed={showHint} disabled={solved} onClick={()=>{clear();suggest(!showHint);}}><Lightbulb/>Подсказка</button>
    </div>
    </>}
  </div>;
}
