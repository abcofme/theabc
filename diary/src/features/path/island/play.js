import { makeScene } from './scene';

// The React tree owns the decisions. The scene only interpolates their effects.
export function campGame(board) {
  const canvas=board.querySelector('canvas');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view={ visible:[], days:1, level:3, bands:0, release:0 };
  let scene, disposed=false, frameId, last, time=0, paused=false;
  let changed=-10, throwAt=-10, releaseAt=-10, target=3;
  const lost=()=>{
    if (disposed) return;
    board.dataset.flat='true';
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
  canvas.addEventListener('webglcontextlost',lost);

  function tick(now) {
    if (disposed) return;
    frameId=requestAnimationFrame(tick);
    if (paused || document.hidden) { last=undefined;return; }
    if (last!=null && now-last<31) return;
    time+=last==null ? 0 : Math.min(0.096,(now-last)/1000);
    last=now;
    const age=time-throwAt;
    view.level+=(target-view.level)*(reduced ? 1:0.32);
    view.arc=reduced ? 1:Math.min(1,age/0.55);
    view.power=reduced ? 0:Math.max(0,1-age/0.81);
    view.joy=reduced ? 0:Math.sin(Math.PI*Math.min(1,(time-Math.max(throwAt,changed))/0.59));
    view.growth=reduced ? 1:Math.min(1,(time-changed)/0.62);
    view.release=releaseAt<0 ? 0:reduced ? 1:Math.min(1,(time-releaseAt)/1.44);
    scene?.draw(reduced?0:time,view);
  }
  frameId=requestAnimationFrame(tick);
  return {
    sync(state,model,blocked) {
      view.visible=['lights',...state.items.filter(id=>!state.hidden.includes(id))];
      view.days=state.days.length;
      view.bands=model.bands;
      view.progress=model.bands/6;
      view.color=model.color;
      if (!model.ending) releaseAt=-10;
      else if (releaseAt<0) releaseAt=time;
      view.kept=model.ending==='keep';
      view.memories=model.memories;
      target=model.level;
      paused=blocked;
    },
    build(id) { view.lastBuild=id;changed=time; },
    choose() { throwAt=time; },
    aim(active) {
      view.aiming=active;
      board.dataset.aim=String(active);
    },
    ignite(button,color) {
      if (reduced) return;
      const spark=board.parentElement.querySelector('.camp-spark');
      if (!spark?.animate) return;
      const from=button.querySelector('.camp-gem').getBoundingClientRect();
      const to=board.getBoundingClientRect();
      const x=from.left+from.width/2-(to.left+to.width*0.60);
      const y=from.top+from.height/2-(to.top+to.height*0.57);
      spark.style.backgroundColor=color;
      spark.animate([
        {transform:'translate('+x+'px,'+y+'px)',opacity:1},
        {transform:'translate('+x*0.35+'px,'+y*0.55+'px) scale(0.75)',opacity:1},
        {transform:'scale(0.25)',opacity:0.6},
      ],{duration:285,easing:'ease-in'});
    },
    dispose() {
      disposed=true;
      cancelAnimationFrame(frameId);
      canvas.removeEventListener('webglcontextlost',lost);
      resize.disconnect();
      scene?.dispose();
    },
  };
}
