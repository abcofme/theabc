import {
  Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, MeshBasicMaterial,
  Object3D, OctahedronGeometry, OrthographicCamera, Plane, Scene, Vector3, WebGLRenderer,
} from 'three';
import { COLS, ROWS } from './tiles';
import { sleepyMoon } from './moon';
import { toys } from './toys';

const count=COLS*ROWS, half=(COLS-1)/2;
const width=6.32, top=2.47, height=7.63;
const x=i=>i%COLS-half;
const y=i=>-Math.floor(i/COLS)-.5;
const clip=n=>Math.min(1,Math.max(0,n));

// The same fixed grid positions are used by the transparent HTML buttons,
// the keyboard focus rings, the fallback artwork and the 3D toy centres.
export function createSky(canvas,onReady) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl || !window.ResizeObserver) return null;
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new Scene();
  const camera=new OrthographicCamera(-width/2,width/2,top,top-height,.1,18);
  camera.position.z=9;
  const key=new DirectionalLight('#fff0d9',2.24);
  key.position.set(-4,6,8);
  const rim=new DirectionalLight('#ffffdf',1.25);
  rim.position.set(1,4,-3);
  const moon=sleepyMoon();
  moon.group.position.set(-1.88,1.31,0);
  moon.group.scale.setScalar(.91);
  scene.add(key,rim,new HemisphereLight('#fff8e9','#acdefd',1.88),moon.group);
  const display=new Group();
  scene.add(display);
  const {shapes,materials}=toys();
  // New pieces emerge at the lip of the board, never through the moon.
  renderer.localClippingEnabled=true;
  const edge=new Plane(new Vector3(0,-1,0),.02);
  materials.forEach(m=>{m.clippingPlanes=[edge];});
  const batches=shapes.map(shape=>materials.map(material=>{
    const mesh=new InstancedMesh(shape,material,2*count);
    mesh.frustumCulled=false;
    display.add(mesh);
    return mesh;
  }));
  const flashes=new InstancedMesh(new OctahedronGeometry(.088),new MeshBasicMaterial(),count*6);
  flashes.frustumCulled=false;
  display.add(flashes);
  const gold=new Color('#ffdd67'), white=new Color('#fffbd1');
  const obj=new Object3D();
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let tiles=[],falls=[],burst=[],last=-5,clock=0,rest=0,guide=[];
  let frame=0,prev=0,visible=true,ready=false;

  function stamp(mesh,px,py,pz,size,roll,squash=0,tilt=0) {
    obj.position.set(px,py,pz);
    obj.rotation.set(-.065,tilt,roll);
    obj.scale.set(size*(1+squash),size*(1-squash),size);
    obj.updateMatrix();
    mesh.setMatrixAt(mesh.count++,obj.matrix);
  }

  function paint() {
    const time=reduced.matches?0:clock;
    const age=reduced.matches?2:clock-last;
    const joy=Math.sin(Math.PI*clip((age-.16)/.64));
    moon.animate(time,rest,joy);
    moon.group.position.y=1.307+.045*Math.sin(time*1.6)+.072*joy;
    if(display.visible) {
      for(const row of batches) for(const mesh of row) mesh.count=0;
      flashes.count=0;
      for(let i=0;i<tiles.length;i++) {
        const {id,kind}=tiles[i];
        const from=falls[i];
        const t=clip((age-.071-.011*(i%COLS))/.252);
        const bounce=from ? Math.sin(Math.PI*clip((age-.323-.011*(i%COLS))/.142)) : 0;
        const pos=y(i)+from*(1-t*t)-bounce*.058;
        const ry=.081*Math.sin(1.8*time+id);
        const turn=.063*Math.cos(time*1.94+id*13.4);
        const lit=guide.includes(i);
        const blink=(time+id*.707)%5<.165 && !reduced.matches;
        const size=(lit ? 1.064+.052*Math.sin(7*time) : 1+.013*Math.sin(2.46*time+id)) *
          (from && y(i)+from>=0 ? clip(t*1.37) : 1);
        stamp(batches[kind][blink?1:0],x(i),pos,.17,size,turn+(from ? .23*(1-t) : 0),bounce*.145,ry);
      }
      burst.forEach(({index,kind},j)=>{
        const t=clip((age-.008*(j%4))/.52);
        if(t===1)return;
        const px=x(index),py=y(index);
        if(t<.34) {
          const s=1+Math.sin(11*t)*.26-clip((t-.16)/.18);
          stamp(batches[kind][1],px,py,.65,Math.max(0,s),t*.86);
        }
        // Five crumbs scatter. One spark curls back up into the moon's cloud.
        for(let k=0;k<6;k++) {
          const a=k*1.257+index;
          const radius=Math.sqrt(t)*.83;
          const u=t*t;
          const dx=k===5 ? (-1.6-px)*u+Math.sin(Math.PI*t)*Math.sin(j) : Math.cos(a)*radius;
          const dy=k===5 ? (1-py)*u : Math.sin(a)*radius+.54*t-.83*t*t;
          const s=k===5 ? .96 : 1-t;
          flashes.setColorAt(flashes.count,k%2 ? gold : white);
          stamp(flashes,px+dx,py+dy,1,s,t*4,-.23,a+t*4);
        }
      });
      for(const row of batches) for(const mesh of row)mesh.instanceMatrix.needsUpdate=true;
      flashes.instanceMatrix.needsUpdate=true;
      if(flashes.instanceColor)flashes.instanceColor.needsUpdate=true;
    }
    renderer.render(scene,camera);
    if(!ready){ready=true;onReady();}
  }

  function tick(now) {
    frame=requestAnimationFrame(tick);
    if(prev && now-prev<(clock-last<.64 ? 15:32))return;
    clock+=Math.min(.075,(now-(prev||now))/1000);
    prev=now;
    paint();
  }
  function resume() {
    cancelAnimationFrame(frame);
    prev=0;
    if (visible && !document.hidden) {
      paint();
      if(!reduced.matches)frame=requestAnimationFrame(tick);
    }
  }
  function resize() {
    const w=Math.min(1000,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2.4)));
    if(w>0)renderer.setSize(w,Math.round(w*height/width),false);
    resume();
  }
  const size=new ResizeObserver(resize);
  size.observe(canvas);
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume();});
  viewport.observe(canvas);
  document.addEventListener('visibilitychange',resume);
  reduced.addEventListener('change',resume);
  return {
    update(next,playing,progress,highlight) {
      if(tiles!==next) {
        const positions=new Map(tiles.map(({id},i)=>[id,i]));
        const ids=new Set(next.map(tile=>tile.id));
        burst=tiles.flatMap(({id,kind},index)=>ids.has(id)?[]:[{index,kind}]);
        const entering=Array(COLS).fill(0);
        next.forEach((tile,i)=>{if(!positions.has(tile.id))entering[i%COLS]++;});
        falls=next.map(({id},i)=>positions.has(id)?y(positions.get(id))-y(i):entering[i%COLS]);
        last=burst.length ? clock : -5;
        tiles=next;
      }
      rest=progress;
      guide=highlight;
      display.visible=playing;
      if(!ready) resize();
      else if(visible && !document.hidden)paint();
    },
    dispose() {
      cancelAnimationFrame(frame);
      size.disconnect();
      viewport.disconnect();
      document.removeEventListener('visibilitychange',resume);
      reduced.removeEventListener('change',resume);
      const resources=new Set();
      scene.traverse(o=>{
        if(o.geometry)resources.add(o.geometry);
        if(o.isInstancedMesh) resources.add(o);
        if(o.material) resources.add(o.material);
        if(o.material?.map)resources.add(o.material.map);
      });
      for(const item of resources)item.dispose();
      renderer.dispose();
      if(!gl.isContextLost())renderer.forceContextLoss();
    },
  };
}
