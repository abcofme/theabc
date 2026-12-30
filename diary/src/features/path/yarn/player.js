import { makeFlat } from './flat.js';

const endOf=rows=>rows.at(-1)?.to ?? 0;

export function makePlayer(stage) {
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=stage.querySelector('canvas');
  let view, dead=false, paused=false, invalid=true;
  let rows=[], progress=0, start=0, target=0, drag=0;
  let raf, last, time=0, age=1;

  function resize() {
    const ratio=Math.min(2,window.devicePixelRatio || 1);
    // В финале квадратная рамка обрезает пустые поля исходной сцены.
    const height=Math.round(stage.clientHeight*ratio);
    view?.resize(Math.round(height*5.02/2.78),height);
    invalid=true;
  }
  function flat() {
    if(dead) return;
    view?.dispose();
    view=makeFlat(stage.querySelector('canvas:last-of-type'),()=>{invalid=true;});
    stage.dataset.view='flat';
    resize();
  }
  function tick(now) {
    if (dead) return;
    raf=requestAnimationFrame(tick);
    if(!view || document.hidden || paused) { last=undefined;return; }
    const still=reduced.matches;
    if(!invalid && (still || (age>=1 && (view.flat || drag))))return;
    if(last!=null && now-last < (age<1 || drag ? 24:49) && !invalid) return;
    const dt=last==null ? 0 : Math.min(.09,(now-last)/1000);
    last=now;
    time+=dt;
    age=still?1:Math.min(1,age+dt/.74);
    const t=age*age*(3-2*age);
    progress=start+(target-start)*t;
    const power=still ? 0 : Math.max(drag,Math.sin(age*Math.PI));
    const visible=rows.filter(r=>r.from<progress).map(r=>({...r,to:Math.min(progress,r.to)}));
    view.draw(visible,still?0:time,power,0,stage.hasAttribute('data-hoop'));
    invalid=false;
  }
  const invalidate=()=>{invalid=true;};
  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  canvas.addEventListener('webglcontextlost',flat);
  reduced.addEventListener('change',invalidate);
  import('./scene.js').then(({makeScene})=>{
    if(dead)return;
    view=makeScene(canvas);
    if(!view) return flat();
    stage.dataset.view='three';
    resize();
  }).catch(flat);
  raf=requestAnimationFrame(tick);
  return {
    set(next,fraction) {
      const to=endOf(next), preview=fraction!=null;
      const goal=preview ? next.at(-1).from + (to-next.at(-1).from)*fraction : to;
      // При быстрой правке можно выбрать другой цвет до конца обратного хода.
      // Продолжаем с общего участка рисунка, чтобы сменился и последний стежок.
      const change=next.findIndex((row,i)=>rows[i] && (row.color!==rows[i].color || row.to!==rows[i].to));
      if(change!==-1) progress=Math.min(progress,next[change].from);
      if(to>=progress) rows=next;
      drag=preview ? fraction : 0;
      target=goal;
      start=preview ? goal : progress;
      age=preview || start===goal ? 1:0;
      invalid=true;
    },
    pause(value) { paused=value;invalid=true; },
    dispose() {
      dead=true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      reduced.removeEventListener('change',invalidate);
      canvas.removeEventListener('webglcontextlost',flat);
      view?.dispose();
    },
  };
}
