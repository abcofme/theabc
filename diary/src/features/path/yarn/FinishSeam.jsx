import { useEffect, useRef, useState } from 'react';
import { seam, stitchesTo } from './weave';

export default function FinishSeam({count, stitch}) {
  const [ready,setReady]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [point,move]=useState(null);
  const grip=useRef(null);
  const next=seam[count];
  const done=!next;
  useEffect(()=>{
    const timer=setTimeout(()=>setReady(true),840);
    return ()=>clearTimeout(timer);
  },[]);
  function draw(e) {
    const g=grip.current;
    if(g?.pointer!==e.pointerId || done || g.index>=seam.length)return;
    const rect=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-rect.left)*300/rect.width,y=(e.clientY-rect.top)*300/rect.height;
    const [tx,ty]=seam[g.index];
    if(Math.hypot(tx-x,ty-y)<22) {
      stitch(++g.index);
      window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
    }
    move([x,y]);
  }
  function stop(e) {
    if(grip.current?.pointer!==e.pointerId)return;
    grip.current=null;
    move(null);
  }
  if(!ready)return null;
  const path=stitchesTo(count);
  return <button type="button" className="knot-seam" disabled={done}
    aria-label={done?'Нить закреплена':'Стежок '+(count+1)+' из '+seam.length}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      grip.current={pointer:e.pointerId,index:count};
      draw(e);
    }}
    onPointerMove={draw} onPointerCancel={stop} onPointerUp={stop} onLostPointerCapture={stop}
    onClick={e=>{if(!e.detail && !done)stitch(count+1);}}>
    <svg viewBox="0 0 300 300" aria-hidden="true">
      {!done && <polyline points={stitchesTo(seam.length)} stroke="#4d2848ad" strokeDasharray="1 6" strokeWidth="2"/>}
      {count>0 && <>
        <polyline points={path} stroke="#642c49" strokeWidth="6"/>
        <polyline points={path} stroke="#ffb434" strokeWidth="4.5"/>
        <polyline points={path} stroke="#fff4a8" strokeWidth="2.8" strokeDasharray="5 3"/>
        {point && !done && <polyline points={[seam[count-1],point].join(' ')} stroke="#ffeb73" strokeWidth="3.5"/>}
      </>}
      {!done && seam.slice(0,-1).map(([x,y],i)=>
        <circle key={i} cx={x} cy={y} r={i<count?3:5} fill={i<count?'#ffe881':'#482940'} stroke="#ffdc9c" strokeWidth="2"/>)}
      {!done && <g transform={'translate('+next.join(' ')+')'}>
        <circle className="knot-glow" r="20" fill="#ffcf405e" stroke="#fff9ce" strokeWidth="2"/>
        <circle r="12" fill="#ffbd36" stroke="#492845" strokeWidth="2"/>
        <path d="M0 -9Q1 -1 8 0Q1 1 0 9Q-1 1 -8 0Q-1 -1 0 -9" fill="#fffde1"/>
      </g>}
    </svg>
  </button>;
}
