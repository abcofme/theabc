// Резервный рендер для Telegram и браузеров без WebGL. Жесты и правила общие.
function makeCanvas(canvas) {
  const c = canvas.getContext('2d');
  function disk(x,y,r,color) {
    c.fillStyle=color;
    c.beginPath();
    c.arc(x,y,r,0,Math.PI*2);
    c.fill();
  }
  function socket({x,y},hot) {
    disk(x,y+3,17,'#17142c');
    disk(x,y,hot?20:17,hot?'#fff5b0':'#b57644');
    disk(x,y-2,16,'#ffcb71');
    disk(x,y-1,12,'#493456');
    disk(x,y+1,10,'#201934');
    disk(x-8,y-12,2,'#fff0c1');
  }
  function cord(a,b,tone) {
    c.save();
    c.translate(a.x,a.y);
    c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    c.lineCap='round';
    c.shadowColor='#160b2bd9';
    c.shadowOffsetY=3;
    c.shadowBlur=5;
    c.fillStyle=tone;
    c.fillRect(0,-6,length,12);
    c.shadowColor='transparent';
    c.lineWidth=2;
    for(let i=0;i<length;i+=6) {
      c.strokeStyle='#3c14354d';
      c.beginPath();c.moveTo(i,-5);c.lineTo(i-4,5);c.stroke();
      c.strokeStyle='#fffbea5c';
      c.beginPath();c.moveTo(i+2,-4);c.lineTo(i,0);c.stroke();
    }
    c.restore();
  }
  function button({x,y},tone) {
    disk(x,y+2,12,'#180f35');
    disk(x,y,12,tone);
    disk(x,y,9,'#30143630');
    for (const dx of [-3,3]) disk(x+dx,y,2,'#392343');
  }
  function bobbin({x,y},tone,active) {
    c.save();
    c.translate(x,y);
    if(active) c.scale(1.13,1.13);
    disk(0,active?8:4,22,'#1b103399');
    if(active)disk(0,0,24,'#fff7c0');
    disk(0,0,21,tone);
    c.clip();
    for(let i=0;i<3;i++) {
      c.rotate(2.1);
      for(let j=2;j<24;j+=4.5) {
        c.beginPath();c.moveTo(-26,j+7);c.quadraticCurveTo(-3,j-8,25,j+1);
        c.strokeStyle='#44173455';c.lineWidth=6;c.stroke();
        c.strokeStyle=tone;c.lineWidth=4;c.stroke();
        c.strokeStyle='#fff5c83b';c.lineWidth=2;c.stroke();
      }
    }
    c.restore();
  }
  return {
    resize(w,h) { canvas.width=w; canvas.height=h; },
    draw({slots,fixed,tips,colors,lift,hover}) {
      c.setTransform(canvas.width/360,0,0,canvas.height/276,0,0);
      c.clearRect(0,0,360,276);
      slots.forEach((s,i)=>{
        if (!fixed.includes(s) && !tips.some(t=>Math.hypot(t.x-s.x,t.y-s.y)<7)) socket(s,i===hover);
      });
      const order=tips.map((_,i)=>i).filter(i=>i!==lift);
      if(lift>=0)order.push(lift);
      order.forEach(i=>cord(fixed[i],tips[i],colors[i]));
      fixed.forEach((p,i)=>button(p,colors[i]));
      order.forEach(i=>bobbin(tips[i],colors[i],i===lift));
    },
    dispose() {},
  };
}

export function createView(root) {
  const [canvas,backup]=root.querySelectorAll('canvas');
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  let view=makeCanvas(backup), state, drawn, start, frame, since, dead=false;
  root.dataset.renderer='canvas';
  function paint(time) {
    frame=null;
    if(!state)return;
    const t=media.matches || !start ? 1 : Math.min(1,Math.max(0,(time-since)/220));
    const smooth=1-(1-t)**3;
    drawn=state.tips.map((end,i)=> t===1 ? end : ({
      x:start[i].x+(end.x-start[i].x)*smooth,
      y:start[i].y+(end.y-start[i].y)*smooth - 8*Math.sin(t*Math.PI)*(start[i]!==end),
    }));
    view.draw({...state,tips:drawn});
    if(t<1) frame=requestAnimationFrame(paint);
  }
  function redraw() {
    if(!dead && !frame)frame=requestAnimationFrame(paint);
  }
  function resize() {
    const dpr=Math.min(2,window.devicePixelRatio || 1);
    view.resize(Math.max(1,Math.round(root.clientWidth*dpr)),Math.max(1,Math.round(root.clientHeight*dpr)));
    redraw();
  }
  function fallback() {
    if(dead)return;
    view.dispose();
    view=makeCanvas(backup);
    root.dataset.renderer='canvas';
    resize();
  }
  const obs=new ResizeObserver(resize);
  obs.observe(root);
  resize();
  canvas.addEventListener('webglcontextlost',fallback);
  import('./knotScene.js').then(({makeKnotScene})=>{
    if(dead)return;
    const next=makeKnotScene(canvas);
    if(next) {
      view=next;
      root.dataset.renderer='three';
      resize();
    }
  }).catch(fallback);
  return {
    render(next) {
      start=next.lift<0 && drawn?.length===next.tips.length ? drawn : null;
      state=next;
      since=performance.now();
      redraw();
    },
    dispose() {
      dead=true;
      canvas.removeEventListener('webglcontextlost',fallback);
      obs.disconnect();
      cancelAnimationFrame(frame);
      view.dispose();
    },
  };
}
