import { makeScene } from './scene';
import { toastHeat, inGold } from './progress';

// Animation runs outside React. Only completed throws, treats and changes to the island
// update the saved game. A pointer release or a second tap both finish a marshmallow.
export function campGame(board, callbacks) {
  const canvas = board.querySelector('canvas');
  const meter = board.querySelector('.camp-heat');
  const log = board.querySelector('.camp-log');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { visible:[], days:1, thinking:false, toast:null, flight:null };
  let scene, disposed=false, frameId, last, time=0;
  let flight, drag, toastStart=null, heat=0, flash=-10, happy=-10, changed=-10, blow=-10;
  let pause=false;
  const point=e=>{
    const rect=board.getBoundingClientRect();
    const x=(e.clientX-rect.x)/rect.width, y=(e.clientY-rect.y)/rect.height;
    return { x:(x-0.5)*10.34, y:1.38+((0.5-y)*9.55+1.15)/0.866, z:2.3 };
  };
  const lost=()=>{
    if (disposed) return;
    board.dataset.flat='true';
    callbacks.fallback();
    scene?.dispose();
    scene=null;
  };
  const resize=new ResizeObserver(()=>scene?.resize());
  makeScene(canvas).then(engine=>{
    if (disposed) { engine.dispose(); return; }
    scene=engine;
    scene.resize();
    resize.observe(board);
    scene.draw(0,view);
    board.dataset.ready='true';
  }).catch(lost);

  function cheer(points,title) {
    happy=time;
    flash=time;
    callbacks.reward(points,title);
  }
  function feed(from) {
    if (flight || drag) return;
    if (toastStart!==null) finishToast();
    flight={ start:time, from:from||{x:2.9,y:0.91,z:1.75} };
    board.dataset.flying='true';
  }
  function down(e) {
    if (drag || flight || !e.isPrimary || e.button!==0) return;
    drag={ id:e.pointerId,x:e.clientX,y:e.clientY,moved:false };
    log.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (drag?.id!==e.pointerId) return;
    if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6 && !drag.moved) return;
    drag.moved=true;
    const pos=point(e);
    view.flight=pos;
    board.dataset.aim=String(near(pos));
  }
  function near(p) {
    return Math.hypot(p.x-1,p.y-1.72)<1.9;
  }
  function cancel() {
    drag=null;
    if (!flight) view.flight=null;
    delete board.dataset.aim;
  }
  function drop(e) {
    if (drag?.id!==e.pointerId) return;
    const moved=drag.moved;
    const pos=point(e);
    cancel();
    if (!moved || near(pos)) feed(moved ? pos : null);
  }
  function startToast() {
    if (toastStart!==null) { finishToast(); return; }
    toastStart=time;
    board.dataset.toast='true';
    callbacks.roast(true);
  }
  function finishToast() {
    if (toastStart===null) return;
    const gold=inGold(heat);
    cheer(gold?3:1,gold?'Золотистый зефир!':heat>0.84?'Румяный зефир':'Мягкий зефир');
    toastStart=null;
    view.toast=null;
    delete board.dataset.toast;
    callbacks.roast(false);
  }

  function tick(now) {
    if (disposed) return;
    frameId=requestAnimationFrame(tick);
    if (pause || document.hidden) { last=undefined; return; }
    if (last!=null && now-last < (flight||drag||toastStart!==null ? 15:32)) return;
    time+=last==null ? 0 : Math.min(0.096,(now-last)/1000);
    last=now;
    if (flight) {
      const t=Math.min(1,(time-flight.start)/(reduced?0.16:0.61));
      const {x,y,z}=flight.from;
      view.flight={x:x+(1-x)*t, y:y+(0.53-y)*t+4.9*t*(1-t), z:z+(1-z)*t};
      if (t===1) {
        cheer(1,'Полено в костре');
        flight=null;
        view.flight=null;
        delete board.dataset.flying;
      }
    }
    if (toastStart!==null) {
      const seconds=time-toastStart;
      heat=toastHeat(seconds);
      view.toast=heat;
      meter.style.setProperty('--heat',(heat*100)+'%');
      meter.dataset.gold=String(inGold(heat));
      if (seconds>=7) finishToast();
    }
    view.power=Math.max(0,1-(time-flash)/1.44);
    view.joy=reduced ? 0:Math.sin(Math.PI*Math.min(1,(time-happy)/0.68));
    view.growth=reduced ? 1:Math.min(1,(time-changed)/0.62);
    view.wind=Math.sin((time-blow)*11)*Math.max(0,1-(time-blow)/1.2);
    scene?.draw(reduced?0:time,view);
  }
  const listeners=[[log,'pointerdown',down],[log,'pointermove',move],[log,'pointerup',drop],
    [log,'pointercancel',cancel],[log,'lostpointercapture',cancel],[canvas,'webglcontextlost',lost]];
  listeners.forEach(([el,name,fn])=>el.addEventListener(name,fn));
  frameId=requestAnimationFrame(tick);
  return {
    sync(state,busy,blocked) {
      view.visible=['lights',...state.items.filter(id=>!state.hidden.includes(id))];
      view.days=state.days.length;
      view.thinking=busy;
      pause=blocked;
    },
    build(id) { view.lastBuild=id; changed=time; happy=time; },
    wave() { happy=time; },
    stoke() { if (time-blow>0.72) { blow=time; flash=time; } },
    feed:()=>feed(),
    startToast,
    releaseToast() { if (toastStart!==null && time-toastStart>0.35) finishToast(); },
    dispose() {
      disposed=true;
      cancelAnimationFrame(frameId);
      listeners.forEach(([el,name,fn])=>el.removeEventListener(name,fn));
      resize.disconnect();
      scene?.dispose();
    },
  };
}
