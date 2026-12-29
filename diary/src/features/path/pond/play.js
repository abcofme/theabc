import { paintLake } from './landscape';
import { lake3d } from './lake3d';
import { WIDTH, HEIGHT, home, leaves, firefly, hitLeaf, trajectory, ease, lerp, jumpPoints } from './motion';

function move(el, {x,y}) {
  el.style.left = x/WIDTH*100+'%';
  el.style.top = y/HEIGHT*100+'%';
}

// Fallback keeps all controls and the same jump physics if WebGL2 isn't available in a WebView.
function flatLake(board) {
  board.dataset.flat = 'true';
  const base = board.querySelector('.pond-home');
  const player = board.querySelector('.pond-player');
  return {
    draw({ pads, frog, air, press, turn }) {
      move(base,pads[3]);
      base.style.scale = pads[3].radius/1.53;
      move(player,{ x:frog.x, y:frog.y - 0.75*frog.height });
      player.style.transform = 'translate(-50%, -86%) scaleY('+(1+air*0.17-press*0.15)+') rotate('+Math.sin(turn)*0.19+'rad)';
    },
    dispose() { delete board.dataset.flat; },
  };
}

function openLake(board) {
  const canvas = board.querySelector('.pond-gl');
  try {
    const gl = canvas.getContext('webgl2', { alpha:true, antialias:true });
    if (gl) return lake3d(canvas,gl);
  } catch { /* Older devices may limit the number of GPU contexts. */ }
  return flatLake(board);
}

// The canvas never owns the diary contents. It only receives three indexed targets.
export function play(board, events) {
  paintLake(board.querySelector('.pond-bg'));
  let lake = openLake(board);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const labels = Array.from(board.querySelectorAll('.pond-leaf'));
  const bug = board.querySelector('.pond-fly');
  const trace = board.querySelector('.pond-arc');
  const splash = board.querySelector('.pond-splash');
  const sparks = board.querySelector('.pond-catch');
  const lantern = board.querySelector('.pond-lantern');
  const pointerToWorld = e => {
    const box=board.getBoundingClientRect();
    return { x:(e.clientX-box.left)*WIDTH/box.width, y:(e.clientY-box.top)*HEIGHT/box.height };
  };
  let clock=0, motionTime=0, last, frameId, flight=null, aim=-1, drag=null, pads, fly, caught=-1, hover=-1;
  let golden=-1, previousGold=-1, graceUntil=0, streak=0, switchAt=0, collected=0;
  const chooseGold = () => {
    previousGold=golden;
    graceUntil=clock+0.16;
    golden=(golden+1+Math.floor(Math.random()*2))%3;
    switchAt=clock+Math.max(1.05,2.4-streak*0.16);
  };
  const show = (effect,point) => {
    move(effect,point);
    effect.classList.remove('spark');
    void effect.offsetWidth;
    effect.classList.add('spark');
  };
  function reward(points) {
    collected+=points;
    events.score(points);
    if (collected>=3) {
      collected%=3;
      show(lantern,{ x:1.75+Math.random()*6.5, y:3.3 });
    }
  }
  function catchLight() {
    if (clock-caught<0.92) return;
    caught=clock;
    show(sparks,fly);
    reward(3);
  }
  function jump(id) {
    if (flight || id<0) return;
    const lit=clock<graceUntil && previousGold===id ? previousGold : golden;
    flight = { id, start:clock, pads, splashed:false, bonus:jumpPoints(id,lit,streak) };
    events.busy(true);
    board.dataset.jumping='true';
    aim=-1;
    hover=-1;
  }
  function draw(now) {
    frameId=requestAnimationFrame(draw);
    if (last!==undefined && now-last < (flight||drag ? 15 : 30)) return;
    const dt = last===undefined ? 0 : Math.min(0.1,(now-last)/1000);
    last=now;
    clock+=dt;
    const free = board.dataset.free==='true';
    if (!free) { golden=-1; previousGold=-1; streak=0; }
    else if (golden<0 || (!reduce && clock>=switchAt && !flight && !drag)) chooseGold();
    if (!reduce && !flight) motionTime += dt;
    const time = reduce ? 0 : clock;
    pads = [...leaves(motionTime,free), { ...home, id:3, radius:1.53 }];
    fly = firefly(reduce ? 0 : clock*(free ? 1.48 : 1));
    const catching = clock-caught<0.92;
    bug.disabled=catching;
    bug.style.opacity=catching ? 0 : 1;
    move(bug,fly);
    let frog={ ...home,height:0 }, air=0, turn=0, press=drag ? 0.8 : 0;
    let look = (aim>=0 ? aim-1 : hover>=0 ? hover-1 : (fly.x-5)*0.095);
    if (flight) {
      const { id,start } = flight;
      const elapsed=(clock-start)*(reduce ? 5 : 1);
      const landing = flight.pads[id];
      const jumpFrame=trajectory(elapsed,landing);
      const { t,pan }=jumpFrame;
      if (!reduce) {
        frog=jumpFrame.frog;
        air=jumpFrame.air;
        turn=2*Math.PI*ease(t)*(id===0 ? -1 : 1);
        press=jumpFrame.squash;
        look=0;
        pads = flight.pads.map((pad,i) => {
          if (i===id) return { ...pad, x:lerp(pad.x, home.x,pan),y:lerp(pad.y, home.y,pan),radius:lerp(pad.radius,1.53,pan) };
          if (i===3) return { ...pad, y:pad.y+pan*3, radius:pad.radius*(1-pan) };
          return { ...pad, y:pad.y+pan*4.2, radius:pad.radius*(1-pan) };
        });
        if (free && air>0.1 && Math.hypot(frog.x-fly.x, frog.y-frog.height*0.75-1.2-fly.y)<0.98) catchLight();
      }
      if (!flight.splashed && t>=1) {
        flight.splashed=true;
        const { points }=flight.bonus;
        streak=flight.bonus.streak;
        splash.querySelector('b').textContent='+'+points;
        show(splash,landing);
        reward(points);
        if (free) events.streak(streak);
      }
      if (pan===1) {
        flight=null;
        delete board.dataset.jumping;
        if (free) chooseGold();
        events.land(id);
        events.busy(false);
        pads=[...leaves(motionTime,free),{ ...home,id:3,radius:1.53 }];
      }
    }
    labels.forEach((button,i) => {
      move(button,pads[i]);
      button.toggleAttribute('data-lit', aim===i);
      button.toggleAttribute('data-gold', golden===i);
      if (board.dataset.flat) button.style.setProperty('--pad-size',pads[i].radius/1.47);
    });
    if (drag && !flight) {
      const dest=aim<0 ? drag.point : pads[aim];
      trace.setAttribute('d','M5 8.86 Q'+((5+dest.x)/2)+' '+(dest.y-2.9)+' '+dest.x+' '+dest.y);
    } else trace.removeAttribute('d');
    lake.draw({ pads,frog,air,press,turn,look,aim,time,golden });
  }

  function pointerDown(e) {
    if (drag || !e.isPrimary || e.button!==0) return;
    if (e.target.closest('.pond-fly')) { catchLight(); return; }
    if (flight) return;
    const point=pointerToWorld(e);
    const id=labels.indexOf(e.target.closest('.pond-leaf'));
    drag={ id:e.pointerId, point, from:point, initial:id<0 ? hitLeaf(point,pads) : id };
    aim=drag.initial;
    board.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    if (flight) return;
    const point=pointerToWorld(e);
    if (!drag) { hover=hitLeaf(point,pads); return; }
    if (drag.id!==e.pointerId) return;
    drag.point=point;
    aim=target(point);
  }
  function target(point) {
    return Math.hypot(point.x-drag.from.x,point.y-drag.from.y)<0.14 ? drag.initial : hitLeaf(point,pads);
  }
  function pointerUp(e) {
    if (drag?.id!==e.pointerId) return;
    const chosen=target(pointerToWorld(e));
    cancel();
    jump(chosen);
  }
  function cancel() {
    aim=-1;
    drag=null;
  }
  function activate(e) {
    if (e.detail!==0) return; // Keyboard or screen reader; pointers are handled on release.
    if (e.target===bug) catchLight();
    else jump(labels.indexOf(e.target));
  }
  function visibility() {
    cancelAnimationFrame(frameId);
    cancel();
    if (!document.hidden) { last=undefined; frameId=requestAnimationFrame(draw); }
  }
  function lost() {
    lake.dispose();
    lake=flatLake(board);
  }
  const listeners = [
    [board,'pointerdown',pointerDown], [board,'pointermove',pointerMove], [board,'pointerup',pointerUp],
    [board,'lostpointercapture',cancel], [board,'pointercancel',cancel], [board,'click',activate],
    [board.querySelector('.pond-gl'),'webglcontextlost',lost], [document,'visibilitychange',visibility],
  ];
  listeners.forEach(([el,type,fn])=>el.addEventListener(type,fn));
  draw(performance.now());
  return () => {
    cancelAnimationFrame(frameId);
    listeners.forEach(([el,type,fn])=>el.removeEventListener(type,fn));
    lake.dispose();
  };
}
