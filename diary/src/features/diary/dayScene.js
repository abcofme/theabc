import {
  BufferGeometry, CatmullRomCurve3, DirectionalLight, Float32BufferAttribute, Group,
  HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera,
  Points, PointsMaterial, PCFSoftShadowMap, Scene, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { softSpot, spot, village } from './dayVillage';

const tau=Math.PI*2;
const {sin,cos}=Math;

// Two convex faces share the rim. Unlike a flat extrusion this catches a
// moving highlight right across the balloon as the character turns.
function heart() {
  const pos=[], index=[], n=56, rings=24;
  for(let j=0;j<=rings;j++) {
    const a=j*Math.PI/rings;
    for(let i=0;i<n;i++) {
      const t=i*tau/n;
      pos.push(sin(a)*(sin(t)**3+.06*sin(t)),
        sin(a)*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t)+1.8)/16,
        .62*cos(a)*(1-.14*sin(a)*cos(2*t)));
      const k=j*n+i, l=j*n+(i+1)%n;
      if(j<rings) index.push(k,l,k+n,l,l+n,k+n);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(pos,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

function balloons(scene) {
  const group=new Group();
  group.position.set(-.98,-.25,0);
  scene.add(group);
  const shape=heart();
  const red=new MeshStandardMaterial({color:'#ff253d',roughness:.27});
  const gold=new MeshStandardMaterial({color:'#ffac17',roughness:.33});
  const pink=new MeshStandardMaterial({color:'#ff7981',roughness:.37});
  const balloon=new Mesh(shape,red);
  balloon.position.set(-1.07,1.53,.39);
  group.add(balloon);
  const curve=new CatmullRomCurve3([
    [-.14,-.27,.1],[-.48,.21,.23],[-.92,.34,.3],[-1.07,.98,.39],
  ].map(p=>new Vector3(...p)));
  group.add(new Mesh(new TubeGeometry(curve,24,.023,6),new MeshStandardMaterial({color:'#fff5bd'})));
  const confetti=Array.from({length:11},(_,i)=>{
    const bit=new Mesh(shape,[red,gold,pink][i%3]);
    scene.add(bit);
    return bit;
  });
  return (time,hop,phase,turn)=>{
    group.rotation.z=.095*sin(1.7*time)+.05*turn-.12*hop;
    group.position.y=-.25+sin(2.5*time)*.045+hop*.49;
    balloon.rotation.set(-.08,.12+.4*sin(1.5*time),.19+.1*cos(2*time));
    balloon.scale.setScalar(.68+.024*sin(time*4)+hop*.13);
    confetti.forEach((bit,i)=>{
      const p=phase-i%3*.045;
      bit.visible=p>0 && p<1;
      if (!bit.visible) return;
      const s=i%2===0 ? -1 : 1;
      bit.position.set(.13+s*(.7+p*(1.9+(i%4)*.69)), .21-(i%4)*.41+4*p*(.8+i%3*.5)-3.5*p*p,1.5);
      bit.rotation.set(0,.66*sin(p*tau+i),s*p*1.35);
      bit.scale.setScalar((.12+.053*(i%3))*sin(Math.PI*Math.sqrt(p)));
    });
  };
}

function flurries(scene,map,snow) {
  const count=snow?56:23;
  const pos=new Float32BufferAttribute(new Float32Array(count*3),3);
  const geo=new BufferGeometry();
  geo.setAttribute('position',pos);
  const points=new Points(geo,new PointsMaterial({
    transparent:true,depthWrite:false,color:snow?'#ffffff':'#ffff81',map,opacity:snow ? .91 : .94,
    sizeAttenuation:false,size:snow?8:11,
  }));
  points.frustumCulled=false;
  scene.add(points);
  return t=>{
    for(let i=0;i<count;i++) {
      const x=(i*4.223%10.8)-5.4+.22*cos(t+i);
      const y=snow ? 3.3-((i*3.1+t*(.23+.085*(i%5)))%6.6) : 1.7*cos(t*.81+i*2.7)+.39*sin(t+i);
      pos.setXYZ(i,x,y,i%3===0?2.55:-.95);
    }
    pos.needsUpdate=true;
  };
}

function character(scene,model,texture) {
  const parts=Object.fromEntries(model.children.map(mesh=>[mesh.name,mesh]));
  const {EyeL,EyeR,Smile,Laugh,JoyEyes,BrowL,BrowR,LeafL,LeafR,FootL,FootR}=parts;
  const body=new Group(), pose=new Group();
  body.position.y=2.05;
  const clay=new MeshStandardMaterial({vertexColors:true,roughness:.67});
  clay.color.setRGB(1.46,1.34,1.2);
  for(const mesh of Object.values(parts)) {
    mesh.material.dispose();
    mesh.material=clay;
    if(mesh!==FootL && mesh!==FootR) {
      body.add(mesh);
      mesh.position.y-=body.position.y;
    } else pose.add(mesh);
  }
  pose.add(body);
  scene.add(pose);
  const shade=spot(scene,texture,.12,-1.839,.1,4.35,2.1,'#243d50',.48,true);
  const shadows=[FootL,FootR].map(f=>spot(scene,texture,f.position.x*.89+.12,-1.835,.13,1.37,1.1,'#422a1b',.68,true));
  const browL=BrowL.position.y,browR=BrowR.position.y;
  return (time,t,turn)=>{
    const breathing=sin(time*2.77);
    const look=sin(.96*time)-.21*cos(1.84*time);
    // Anticipation, ballistic jump, compression on landing, spring back.
    const u=Math.min(1,Math.max(0,(t-.14)/.55));
    const hop=4*u*(1-u);
    const squat=t<.14 ? sin(t/.14*Math.PI) : t>.69 && t<.95 ? sin((t-.69)/.26*Math.PI) : 0;
    const smile=t>.14 && t<1.09;
    const blink=Math.min(1,Math.abs((time+1)%3.68-2.23)*12);
    pose.position.set(.14+.056*sin(time*1.53),-1.855+hop*.72,0);
    pose.rotation.y=-.22+look*.22+turn*.59+hop*.24;
    pose.scale.set(.874+squat*.043,.877+.008*breathing-.079*squat+.02*hop,.88);
    body.position.y=2.05+.025*breathing;
    body.rotation.z=.041*cos(time*1.96)+.064*look+.15*hop-turn*.075;
    body.rotation.x=.038*breathing+.095*squat-.084*hop;
    FootL.rotation.x=hop*-.72;
    FootR.rotation.x=hop*.57;
    FootL.rotation.z=.3*hop;
    FootR.rotation.z=-.42*hop;
    LeafL.rotation.z=.12*sin(time*3.57)-.42*hop+.25*squat;
    LeafR.rotation.z=-.1*cos(time*3.48)+.32*hop-.23*squat;
    BrowL.position.y=browL+.05*look+.096*hop;
    BrowR.position.y=browR+.058*cos(2*time)+.051*hop;
    EyeL.scale.y=EyeR.scale.y=Math.max(.07,blink);
    EyeL.visible=EyeR.visible=Smile.visible=!smile;
    JoyEyes.scale.setScalar(smile?1:0);
    Laugh.scale.setScalar(smile?1:0);
    shade.material.opacity=.48-hop*.32;
    shade.scale.setScalar(1+hop*.23);
    for(const shadow of shadows)shadow.material.opacity=.63*(1-hop);
    return hop;
  };
}

function free(root) {
  root.background?.dispose();
  const resources=new Set();
  root.traverse(o=>{
    if(o.geometry)resources.add(o.geometry);
    if(o.material)resources.add(o.material);
    if(o.material?.map)resources.add(o.material.map);
  });
  for (const resource of resources) resource.dispose();
}

// The stand's connect-src is deliberately limited to /test/api/. Keep the
// binary inside a lazy module, then parse locally without a fetch to /assets.
async function loadBook() {
  const {default: source}=await import('../../assets/diary-day.glb?url&inline');
  const loader=new GLTFLoader();
  if (!source.startsWith('data:')) return loader.loadAsync(source); // Vite dev
  const raw=atob(source.slice(source.indexOf(',')+1));
  const bytes=new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return loader.parseAsync(bytes.buffer,'');
}

// Only mounted inside the test diary. Stop both rendering and animation clocks
// off screen; a background tab never consumes GPU time to advance the scene.
export async function playDay(canvas,signal,onReady) {
  if(!window.WebGL2RenderingContext || !window.IntersectionObserver || !window.ResizeObserver) return;
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
  if(!gl) return;
  const {scene:model}=await loadBook();
  if(signal.aborted){free(model);return;}
  const {winter,theme}=document.documentElement.dataset;
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=PCFSoftShadowMap;
  const scene=new Scene();
  const camera=new OrthographicCamera(-5,5,3.125,-3.125,.1,55);
  camera.position.set(0,2.25,17);
  camera.lookAt(0,0,0);
  const sun=new DirectionalLight('#ffefd6',2.05);
  sun.position.set(-6,8,5);
  sun.castShadow=true;
  sun.shadow.mapSize.set(768,768);
  Object.assign(sun.shadow.camera,{left:-7,right:7,bottom:-6,top:6,near:.2,far:25});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.023;
  sun.shadow.bias=-.00015;
  const rim=new DirectionalLight('#fff4dc',1.45);
  rim.position.set(3,4,-4);
  scene.add(sun,rim,new HemisphereLight('#e5f6ff',winter?'#b0d6ff':'#ffdea8',1.48));
  const map=softSpot();
  const breathe=village(scene,map,winter,theme==='dark');
  const weather=flurries(scene,map,!!winter);
  const balloon=balloons(scene);
  const act=character(scene,model,map);
  scene.traverse(item=>{
    if(item.material?.isMeshStandardMaterial) {
      item.castShadow=true;
      item.receiveShadow=true;
    }
  });
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,previous=0,elapsed=.28,lastHop=-10,visible=true,turn=0,want=0;
  let ready=false;
  function paint() {
    const t=elapsed-lastHop;
    const jump=act(elapsed,t,turn);
    balloon(elapsed,jump,(t-.18)/1.07,turn);
    weather(elapsed);
    breathe(elapsed);
    renderer.render(scene,camera);
    if(!ready && !signal.aborted){ready=true;onReady();}
  }
  function tick(now) {
    frame=requestAnimationFrame(tick);
    if(previous && now-previous<31)return;
    elapsed+=Math.min(.066,(now-(previous||now))/1000);
    previous=now;
    turn+=(want-turn)*.17;
    paint();
  }
  function refresh() {
    cancelAnimationFrame(frame);
    previous=0;
    if(visible && !document.hidden) {
      paint();
      if(!motion.matches)frame=requestAnimationFrame(tick);
    }
  }
  function resize() {
    const w=Math.min(1050,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2.25)));
    if(w>0)renderer.setSize(w,Math.round(w*.625),false);
    refresh();
  }
  const resizeObserver=new ResizeObserver(resize);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
  const stop=()=>{
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    observer.disconnect();
    sun.shadow.dispose();
    free(scene);
    renderer.dispose();
    if (!gl.isContextLost()) renderer.forceContextLoss();
  };
  signal.addEventListener('abort',stop,{once:true});
  motion.addEventListener('change',refresh,{signal});
  document.addEventListener('visibilitychange',refresh,{signal});
  resizeObserver.observe(canvas);
  observer.observe(canvas);
  resize();
  return {
    cheer(){
      if(motion.matches) {
        lastHop=elapsed-lastHop<1 ? -10 : elapsed-.85;
        paint();
      } else lastHop=elapsed;
    },
    turn(to){want=to;},
  };
}
