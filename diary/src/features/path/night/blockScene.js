import {
  Color, DirectionalLight, HemisphereLight, IcosahedronGeometry, InstancedMesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry,
  OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import { SIZE } from './blocks';
import { stage, trayX, pieceScale } from './blockTouch';
import { sleepyMoon } from './moon';
import { clayBlocks } from './clayBlocks';

const half=SIZE/2;
const X=i=>i%SIZE-half+.5;
const Y=i=>-Math.floor(i/SIZE)-.5;
const clamp=t=>Math.max(0,Math.min(1,t));
const wave=t=>Math.sin(Math.PI*clamp(t));
const white=new Color('#fffbbe');
const honey=new Color('#ffb122');
const pale=new Color('#e0ffff');

export function mountBlocks(canvas,ready) {
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!context) return;
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new Scene();
  const camera=new OrthographicCamera(-stage.width/2,stage.width/2,stage.top,stage.top-stage.height,.1,28);
  camera.position.z=12;
  const key=new DirectionalLight('#fff0d9',2.24);
  key.position.set(-4,6,8);
  const rim=new DirectionalLight('#fff5da',1.25);
  rim.position.set(1,4,-3);
  const moon=sleepyMoon();
  moon.group.scale.setScalar(.91);
  moon.group.position.set(-2.97,1.31,0);
  scene.add(key,rim,new HemisphereLight('#fff8e9','#acdefd',1.88),moon.group);
  const {geometry,material,colors}=clayBlocks();
  const bodies=new InstancedMesh(geometry,material,128);
  const crumbs=new InstancedMesh(new IcosahedronGeometry(1,0),new MeshStandardMaterial({roughness:.72}),320);
  const sparks=new InstancedMesh(new OctahedronGeometry(1),new MeshBasicMaterial(),160);
  const batches=[bodies,crumbs,sparks];
  for(const mesh of batches) {
    mesh.frustumCulled=false;
    scene.add(mesh);
  }
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const obj=new Object3D(), tint=new Color();
  function add(mesh,color,x,y,z,s,rx=0,ry=0,rz=0,squash=0) {
    if(s<.004)return;
    obj.position.set(x,y,z);
    obj.rotation.set(rx,ry,rz);
    obj.scale.set(s*(1+squash),s*(1-squash),s);
    obj.updateMatrix();
    mesh.setColorAt(mesh.count,color);
    mesh.setMatrixAt(mesh.count++,obj.matrix);
  }
  function shine(x,y,z,s) {
    add(sparks,white,x,y,z,s,0,0,0,.62);
    add(sparks,white,x,y,z+.01,s*1.14,0,0,0,-.69);
  }

  let state,visible=true,frame=0,last=0,clock=0,landed=-5,hit=-5,loaded=false;
  const arriving=new Map();
  function paint() {
    if(!state)return;
    const {board,held,move,match,progress}=state;
    for(const mesh of batches)mesh.count=0;
    const still=motion.matches;
    const time=still?0:clock;
    const age=still?3:clock-landed;
    const joy=move?.lines ? wave((age-.06)/.83) : .24*wave(age/.42);
    moon.animate(time,progress,joy);
    moon.group.position.y=1.31+.036*Math.sin(time*1.7)+joy*.047;

    // Blocks already laid down press into the tray. A complete line ripples
    // outwards as the clay breaks up, leaving every other cell in place.
    for(let i=0;i<board.cells.length;i++) {
      const px=X(i),py=Y(i);
      if(age<1 && move?.cleared.includes(i)) {
        const color=colors[move.before[i] ?? move.color];
        const d=Math.hypot(px-move.x,py-move.y);
        const t=clamp((age-.096-d*.025)/.54);
        if(t===1)continue;
        tint.copy(color).lerp(white,.72*wave((t+.1)*2.1));
        const size=1+wave(t*4.5)*.11-clamp((t-.18)*4.5);
        add(bodies,tint,px,py,.24+wave(t*3)*.33,size,-t,t,.29*t);
        if(t>.12) {
          const u=(t-.12)/.88;
          for(let k=0;k<4;k++) {
            const a=k*Math.PI*.5+i*4.11;
            const r=(.57+k*.19)*Math.sqrt(u);
            add(crumbs,color,px+Math.cos(a)*r,py+Math.sin(a)*r+.72*u-u*u,1.1+k*.03,
              (.09+.037*k)*(1-u),a,t*6,a+t*8);
          }
          shine(px+Math.sin(i*28)*.36,py+.84*u,1.55,.14*wave(u));
        }
        continue;
      }
      const color=board.cells[i];
      if(color===null)continue;
      const fresh=move?.placed.includes(i);
      const bounce=fresh ? wave(age/.19) : 0;
      const clear=match?.cleared.includes(i);
      tint.copy(colors[color]);
      if(clear)tint.lerp(white,.41+.14*Math.sin(time*9));
      const intro=still ? 1:clamp((clock-i%SIZE*.012)/.26);
      add(bodies,tint,px,py-.035*bounce,.2,.91+.09*intro+.07*wave(intro),0,0,0,.075*bounce);
      if(clear && i%3===0) shine(px-.21,py+.14,.77,.081+.045*Math.cos(time*7+i));
    }

    board.hand.forEach((piece,slot)=>{
      if(!piece)return;
      const active=held?.slot===slot;
      const flying=active && held.drag;
      const picked=active && !flying;
      const t=still?1:clamp((clock-arriving.get(piece.id))/.3);
      const s=flying?1:pieceScale(piece)*(t+.1*wave(t))*(picked ? 1.075 : 1);
      const sx=flying ? held.x-half+piece.w/2 : trayX(slot);
      const sy=flying ? -held.y-piece.h/2 : -stage.trayY-.26*(1-t)+(picked ? .088 : 0);
      const sway=still || flying?0:.048*Math.sin(time*2.7+slot*2.3);
      const tilt=flying ? .05 : -.07;
      const error=state.wrong===slot && !still && clock-hit<.36 ? .12*Math.sin((clock-hit)*47) : 0;
      for(const [a,b] of piece.shape) {
        const x=sx+(a-(piece.w-1)/2)*s+error;
        const y=sy-(b-(piece.h-1)/2)*s+sway;
        add(bodies,colors[piece.color],x,y,flying?1.86:.55,s,tilt,sway*2,sway*.48);
      }
    });
    if(move?.lines && age<.96 && age>.21) {
      // A tiny comet carries the line up to the sleeping moon.
      for(let j=0;j<10;j++) {
        const t=clamp((age-.21-j*.016)/.59);
        const px=move.x*(1-t)-2.5*t+1.12*wave(t);
        const py=move.y*(1-t)+1.4*t;
        if(!j) shine(px,py,1.83,.21*wave(t));
        else add(crumbs,j%2?honey:pale,px,py,1.78,.115*(1-j/10)*wave(t));
      }
    }
    for(const mesh of batches) {
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
    renderer.render(scene,camera);
    if(!loaded){loaded=true;ready();}
  }
  function tick(now) {
    frame=requestAnimationFrame(tick);
    const quick=state?.held?.drag || clock-landed<1 || clock-hit<.4;
    if(last && now-last<(quick?14:32))return;
    clock+=Math.min(.075,(now-(last||now))/1000);
    last=now;
    paint();
  }
  function resume() {
    cancelAnimationFrame(frame);
    last=0;
    if(visible && !document.hidden) {
      paint();
      if(!motion.matches)frame=requestAnimationFrame(tick);
    }
  }
  function resize() {
    const w=Math.min(1080,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2.4)));
    if(w>0)renderer.setSize(w,Math.round(w*stage.height/stage.width),false);
    resume();
  }
  const size=new ResizeObserver(resize);
  size.observe(canvas);
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume();});
  viewport.observe(canvas);
  document.addEventListener('visibilitychange',resume);
  motion.addEventListener('change',resume);
  return {
    update(next) {
      if(next.move && state?.move!==next.move)landed=clock;
      if(next.wrong!=null && next.wrong!==state?.wrong)hit=clock;
      if(!state || next.board!==state.board) {
        const ids=next.board.hand.filter(Boolean).map(p=>p.id);
        for(const id of arriving.keys())if(!ids.includes(id))arriving.delete(id);
        ids.forEach(id=>{if(!arriving.has(id))arriving.set(id,state ? clock : -.24);});
      }
      state=next;
      if(!loaded)resize();
      else if(motion.matches && !document.hidden)paint();
    },
    dispose() {
      cancelAnimationFrame(frame);
      size.disconnect();
      viewport.disconnect();
      document.removeEventListener('visibilitychange',resume);
      motion.removeEventListener('change',resume);
      const assets=new Set();
      scene.traverse(o=>{
        if(o.geometry)assets.add(o.geometry);
        if(o.material)assets.add(o.material);
        if(o.material?.map)assets.add(o.material.map);
        if(o.isInstancedMesh)assets.add(o);
      });
      for(const asset of assets)asset.dispose();
      renderer.dispose();
      if(!context.isContextLost())renderer.forceContextLoss();
    },
  };
}
