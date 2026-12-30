import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flame, Lightbulb } from 'lucide-react';
import { SIZE, preview, put, suggestion } from './blocks';
import { anchor, cellUnderPointer, locate, pieceScale, stage } from './blockTouch';
import star from '../../../assets/ember/star.webp';
import './block-play.css';

const names=['Жёлтый','Коралловый','Бирюзовый','Зелёный','Оранжевый','Голубой'];
const tint=['#ffdc62','#ff685a','#42edd3','#ace957','#ff9e50','#6bcfff'];
const pct=n=>n*100+'%';

function ClayStage({ board, held, move, match, wrong, progress }) {
  const ref=useRef(null);
  const scene=useRef(null);
  const pose=useRef(null);
  const [live,setLive]=useState(false);
  useLayoutEffect(()=>{
    pose.current={board,held,move,match,wrong,progress};
    scene.current?.update(pose.current);
  },[board,held,move,match,wrong,progress]);
  useEffect(()=>{
    const canvas=ref.current;
    let active=true;
    function clear() {
      active=false;
      canvas.removeEventListener('webglcontextlost',lost);
      scene.current?.dispose();
      scene.current=null;
    }
    function lost() { clear(); setLive(false); }
    if (!window.WebGL2RenderingContext || !window.IntersectionObserver || !window.ResizeObserver) return;
    canvas.addEventListener('webglcontextlost',lost);
    import('./blockScene').then(({mountBlocks})=>{
      if(!active)return;
      scene.current=mountBlocks(canvas,()=>setLive(true));
      scene.current?.update(pose.current);
    }).catch(lost);
    return clear;
  },[]);
  return <canvas className="clay-sky" data-live={live} ref={ref} aria-hidden="true" width="860" height="1328"/>;
}

// The same six rendered clay cubes provide a playable board during loading
// and on phones that do not support WebGL. All hit targets are native buttons.
function Cube({ color, style }) {
  return <i className="clay-cube" aria-hidden="true" style={{...style,backgroundPositionX:pct(color/5)}}/>;
}

function Piece({ piece, floating }) {
  const s=floating ? 1 : pieceScale(piece);
  const width=floating ? SIZE : stage.width/3;
  const height=floating ? SIZE : 2.56;
  return piece.shape.map(([x,y],i)=><Cube key={i} color={piece.color} style={{
    width:pct(s/width), height:pct(s/height),
    left:pct(floating ? (floating.x+x)/SIZE : .5+(x-piece.w/2)*s/width),
    top:pct(floating ? (floating.y+y)/SIZE : .5+(y-piece.h/2)*s/height),
  }}/>);
}

function statusLine(held,move,wrong,match,free) {
  if(wrong!==null)return 'Здесь не помещается. Попробуй рядом';
  if(held?.keyboard)return match ? 'Нажми Enter, чтобы поставить фигуру' : 'Здесь занято. Сдвинь фигуру стрелками';
  if(held?.hint)return 'Коснись подсвеченного места';
  if(held && !held.drag)return 'Коснись клетки, чтобы поставить фигуру';
  if(held?.drag && match?.lines)return 'Отпусти, чтобы собрать линию';
  if(held?.drag)return 'Поставь на свободные клетки';
  if(move?.lines>1)return 'Сразу несколько линий!';
  if(move?.lines)return free?'Линия собрана!':'Линия собрана! Откроем вопрос';
  if(move?.refreshed)return 'Вот новые фигуры, которые поместятся';
  return 'Собери полный ряд или столбец';
}

export default function BlockPlay({ board, setBoard, progress, onFinish, free }) {
  const [held,hold]=useState(null);
  const [move,setMove]=useState(null);
  const [wrong,reject]=useState(null);
  const grid=useRef(null);
  const grip=useRef(null);
  const busy=useRef(false);
  const timer=useRef(null);
  const piece=held && board.hand[held.slot];
  const target=held?.target;
  const match=target && preview(board.cells,piece,target.x,target.y);
  const haptic=window.Telegram?.WebApp?.HapticFeedback;
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  function choose(slot) {
    if(busy.current || grip.current)return;
    reject(null);
    hold(held?.slot===slot && !held.hint ? null : {slot});
    haptic?.selectionChanged?.();
  }
  function guide() {
    if(busy.current || grip.current)return;
    const best=suggestion(board);
    if(!best)return;
    reject(null);
    hold({slot:best.slot,target:{x:best.x,y:best.y},hint:true});
  }
  function place(slot,position) {
    if(busy.current)return;
    const p=board.hand[slot];
    const next=position && put(board,slot,position.x,position.y);
    if(!next) {
      hold({slot});
      reject(slot);
      return;
    }
    busy.current=true;
    hold(null);
    reject(null);
    setMove({...next, before:board.cells, color:p.color, x:position.x+p.w/2-SIZE/2, y:-position.y-p.h/2});
    setBoard(next.board);
    haptic?.impactOccurred?.(next.lines?'medium':'light');
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>{
      busy.current=false;
      if(next.lines && !free)onFinish();
      else if(next.lines || next.refreshed)setMove(null);
    },next.lines ? 1040 : next.refreshed ? 540:135);
  }
  function down(event,slot) {
    if(!event.isPrimary || event.button!==0 || grip.current || busy.current)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current={slot,id:event.pointerId,x:event.clientX,y:event.clientY,drag:false};
    reject(null);
  }
  function position(event,slot) {
    const point=cellUnderPointer(event,grid.current.getBoundingClientRect());
    return locate(board.cells,board.hand[slot],point,event.pointerType==='touch');
  }
  function drag(event) {
    const g=grip.current;
    if(!g || g.id!==event.pointerId)return;
    if(!g.drag && Math.hypot(event.clientX-g.x,event.clientY-g.y)<5)return;
    g.drag=true;
    const next=position(event,g.slot);
    hold({slot:g.slot,drag:true,...next});
  }
  function release(event) {
    const g=grip.current;
    if(!g || g.id!==event.pointerId)return;
    grip.current=null;
    if(!g.drag) choose(g.slot);
    else {
      const drop=position(event,g.slot);
      if(!drop.target && drop.y>=SIZE-.3)hold(null);
      else place(g.slot,drop.target);
    }
  }
  function cancel(event) {
    if(grip.current?.id!==event.pointerId)return;
    grip.current=null;
    hold(null);
  }
  function tap(index) {
    if(grip.current || busy.current)return;
    if(!piece) {guide();return;}
    const where=match?.placed.includes(index) ? target : anchor(board.cells,piece,index);
    place(held.slot,where);
  }
  function key(event,slot) {
    if(grip.current || busy.current)return;
    if(event.key==='Escape'){hold(null);return;}
    if(event.key==='Enter' && held?.slot===slot && target) {
      event.preventDefault();
      place(slot,target);
      return;
    }
    const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if(!step)return;
    event.preventDefault();
    const p=board.hand[slot], from=held?.slot===slot && target ? target : {x:Math.floor((SIZE-p.w)/2),y:SIZE-p.h};
    const x=Math.min(SIZE-p.w,Math.max(0,from.x+step[0]));
    const y=Math.min(SIZE-p.h,Math.max(0,from.y+step[1]));
    reject(null);
    hold({slot,target:{x,y},keyboard:true});
  }
  const hint=statusLine(held,move,wrong,match,free);
  const cells=board.cells;
  return <div className="clay-game">
    <div className="clay-stage" style={{'--pick-color':piece ? tint[piece.color] : undefined}}>
      <header className="clay-header">
        <h2>Перед сном</h2>
        <span className="clay-points" aria-label={'Очки '+board.score+(board.streak>1 ? ', серия '+board.streak : '')}>
          <img alt="" src={star} width="25" height="25"/><b key={board.score}>{board.score}</b>
          {board.streak>1 && <small><Flame size={15} fill="currentColor"/>{board.streak}</small>}
        </span>
        <button type="button" className="clay-help" aria-label="Подсказать ход" onClick={guide}>
          <Lightbulb size={24} strokeWidth={2.5} />
        </button>
      </header>
      <ClayStage board={board} held={held} move={move} match={match} wrong={wrong} progress={progress}/>
      <div className="clay-grid" ref={grid} role="group" aria-label="Поле восемь на восемь">
        {cells.map((color,i)=>{
          const here=match?.placed.includes(i);
          const glow=match?.cleared.includes(i);
          const conflict=held?.keyboard && !match && piece.shape.some(([dx,dy])=>(target.y+dy)*SIZE+target.x+dx===i);
          return <button type="button" key={i} data-block={color ?? ''} data-spot={here||undefined}
            data-conflict={conflict||undefined} data-line={glow||undefined} aria-label={'Ряд '+(1+Math.floor(i/SIZE))+', столбец '+(1+i%SIZE)+
              (color===null ? here?', сюда':', свободно':', занят')}
            onClick={()=>tap(i)}>
            {color!==null && <Cube color={color}/>}
            {here && !held.drag && <i aria-hidden="true" className="clay-mark"/>}
          </button>;
        })}
        {piece && held.drag && <Piece piece={piece} floating={held}/>}
        {move && <b key={board.score} aria-hidden="true" className="clay-bonus" data-clear={move.lines>0}
          style={{left:pct(.5+move.x/10),top:pct(Math.max(.18,-move.y/SIZE))}}>+{move.points}</b>}
      </div>
      <div className="clay-tray" role="group" aria-label="Перенеси фигуру на поле">
        {board.hand.map((item,slot)=>item ?
          <button type="button" key={item.id} className="clay-piece"
            aria-label={'Фигура '+(slot+1)+'. '+names[item.color]+', '+item.shape.length+' кл.'}
            aria-pressed={held?.slot===slot} data-wrong={wrong===slot||undefined}
            data-shape={item.shape.map(([x,y])=>x+','+y).join(' ')}
            data-drag={held?.slot===slot && held.drag||undefined}
            onPointerDown={e=>down(e,slot)} onPointerMove={drag} onPointerUp={release}
            onPointerCancel={cancel} onLostPointerCapture={cancel} onKeyDown={e=>key(e,slot)}
            onClick={e=>{if(e.detail===0)choose(slot);}}>
            <Piece piece={item}/>
          </button> : <span aria-hidden="true" key={'empty'+slot} className="clay-slot"/>)}
      </div>
    </div>
    <div className="clay-tip" role="status">{hint}</div>
  </div>;
}
