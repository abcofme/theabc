import {
  AdditiveBlending, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, PointLight, Scene,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import diary from '../../../assets/island/diary.glb?url&inline';
import { horizon } from './horizon';
import { decor, haloTexture, land, log, tent, tools } from './craft';

const cycle = Math.PI*2;
const ease = t => t*t*(3-2*t);
const clamp = t=>Math.max(0,Math.min(t,1));
const months = 30;

function dispose(root) {
  const resources = new Set();
  root.traverse(obj => {
    if (obj.isInstancedMesh) resources.add(obj);
    if (obj.geometry) resources.add(obj.geometry);
    if (obj.material) {
      resources.add(obj.material);
      if (obj.material.map) resources.add(obj.material.map);
    }
  });
  resources.forEach(o=>o.dispose());
}

function loadBook() {
  // The test site's connect-src only permits its API. Parse the bundled GLB
  // without fetching an asset URL (including data: URLs) in the WebView.
  const loader=new GLTFLoader();
  if (import.meta.env.DEV && !diary.startsWith('data:')) return loader.loadAsync(diary);
  const raw=atob(diary.slice(diary.indexOf(',')+1));
  const bytes=new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return loader.parseAsync(bytes.buffer,'');
}

export async function makeScene(canvas, { banner=false, capture=false } = {}) {
  const gl=canvas.getContext('webgl2',{ antialias:true, alpha:false, preserveDrawingBuffer:capture });
  if (!gl) throw new Error('WebGL2 unavailable');
  const {scene:book}=await loadBook();
  const renderer=new WebGLRenderer({canvas, context:gl, antialias:true, preserveDrawingBuffer:capture});
  const scene=new Scene();
  const background=new CanvasTexture(horizon(banner));
  background.colorSpace=SRGBColorSpace;
  scene.background=background;
  const w=banner ? 7.24:10.34;
  const h=banner ? 3.43:9.55;
  const camera = new OrthographicCamera(-w/2,w/2,h/2,-h/2,0.1,70);
  const target=new Vector3(0,banner?1.21:1.38,0);
  camera.position.copy(target).add(new Vector3(0,banner?7.3:15,26));
  camera.lookAt(target);
  const texture=haloTexture();
  const craft=tools(texture);
  const put=(object,x=0,y=0,z=0,parent=scene)=>{
    parent.add(object);
    object.position.set(x,y,z);
    return object;
  };
  const make=(shape,...xyz)=>put(craft(shape),...xyz);
  const sprite=(color,x,y,z,size,opacity)=>{
    const m=new SpriteMaterial({map:texture,color,opacity,transparent:true,blending:AdditiveBlending,depthWrite:false});
    const s=put(new Sprite(m),x,y,z);
    s.scale.setScalar(size);
    return s;
  };
  put(new HemisphereLight(0xffedff,0xd398cd,1.02));
  put(new DirectionalLight(0xffe6c6,1.82),-6,9,3);
  put(new DirectionalLight(0x929eff,1.97),2,3,-5);
  const warm=put(new PointLight(0xff7d26,6,6.6,1.7),1,1.04,1.13);
  make(land);
  const patches = {
    flowers:make(decor.flowers),
    lights:make(decor.lights),
    cabin:make(decor.cabin,1.49,0.05,-2.14),
    rabbit:make(decor.rabbit,-2.14,0.07,1.91),
    boat:make(decor.boat,2.13,-0.65,4.22),
    tree:make(decor.tree,-0.62,0.05,-2.42),
  };
  const shelter=make(tent,1.49,0.05,-2.14);
  patches.cabin.rotation.y=shelter.rotation.y=-0.26;
  patches.rabbit.rotation.y=0.46;
  patches.boat.rotation.y=0.31;
  const light=put(new PointLight(0xff9834,2.7,3.8,1.6),1,0.96,-0.71);
  const windowGlow=sprite(0xff9132,1.52,1.01,-0.98,1.74,0.64);
  const lights=Array.from({ length:13 },(_,i)=>{
    const u=i/12;
    return sprite(0xffb232,u*6.28-3.1,2.89-0.81*Math.sin(u*Math.PI)-0.25*u,-1.08,0.64,0.77);
  });

  // One new marker per visit day. The last month forms a constellation beside the shore.
  const markers=Array.from({length:months},(_,i)=>{
    const x=0.62+Math.sin(i*3.13+0.5)*0.43+0.08*i;
    return sprite(0xffc736,x,0.29+0.07*(i%3),2.52-0.023*i,0.24,0.8);
  });
  const hero=put(new Group(),-1.23,0.137,0.48);
  hero.add(book);
  hero.scale.setScalar(banner ? 0.595:0.66);
  const cover=book.getObjectByName('Book');
  const eyes=['EyeL','EyeR'].map(name=>book.getObjectByName(name));
  const top=put(new Group(),0,0.49,0,book);
  for(const obj of [cover,...eyes]) {
    obj.position.y-=0.49;
    top.add(obj);
  }
  book.traverse(obj=>{
    if(!obj.isMesh) return;
    obj.material.dispose();
    obj.material = new MeshStandardMaterial({vertexColors:true, roughness:0.86});
  });
  const stack=put(new Group(),2.89,0.21,1.755);
  stack.rotation.y=0.82;
  for(let i=0;i<6;i++) {
    const row=i<3?0:i<5?1:2;
    const wood=make(log,0,row*0.267,[-0.31,0,0.31,-0.158,0.158,0][i],stack);
    wood.rotation.y=Math.sin(i)*0.09;
    const fuel=make(log,1+0.17*Math.sin(i),0.38,1+0.16*Math.cos(i));
    fuel.rotation.set(0.13,i*cycle/6,0.55);
    fuel.scale.x=1.36;
  }
  const flying=make(log);

  // The tongues are deformable meshes with different phases and nested, unlit cores.
  const tongues = [
    [0,0,0.51,1.05,0xff5605],[-0.36,0.21,0.32,0.62,0xff8412],[0.31,0.22,0.325,0.74,0xff7504],
    [-0.06,0.33,0.398,0.82,0xffb31b],[0.11,0.5,0.288,0.59,0xffe256],[-0.09,0.58,0.21,0.43,0xfff8a5],
  ].map(([x,z,r,length,ink])=>{
    const mesh=put(new Mesh(new SphereGeometry(1,16,14),new MeshBasicMaterial({color:ink})),1+x,0.435,1+z);
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const t=(pos.getY(i)+1)/2;
      const taper=1.12-0.94*t*t;
      pos.setXYZ(i,pos.getX(i)*taper*r,t*length*1.83,pos.getZ(i)*taper*r);
    }
    return { mesh,position:pos,base:pos.array.slice() };
  });
  const glow=sprite(0xff7514,1,1.16,1.56,4.9,0.54);
  const heart=sprite(0xffc226,1,0.72,1.8,2,0.67);
  const particles=new InstancedMesh(new SphereGeometry(1,6,5),new MeshBasicMaterial(),79);
  particles.frustumCulled=false;
  scene.add(particles);
  const dot=new Object3D();
  for(let i=0;i<particles.count;i++) particles.setColorAt(i,new Color(i<40?i%2?0xffca33:0xfff1a4:0x6abbd3));

  const skewer=put(new Group());
  const stick=make(({tube})=>tube(0x78442c,0,0,0,0.047,1.56,0.047),0,-1.17,0,skewer);
  stick.rotation.z=0;
  skewer.rotation.set(-0.49,0,0.84);
  const white=new Color(0xffefd6), gold=new Color(0xc96924);
  const marsh=make(({beam})=>beam(0xffffff,0,0,0,0.49,0.58,0.5),0,0,0,skewer).children[0];
  marsh.material=marsh.material.clone();
  const ash=sprite(0xffba57,0,0,0,0.93,0.72);
  function draw(t, {visible=[], days=1, power=0, flight=null, toast=null, joy=0, thinking=false, lastBuild=null, growth=1, wind=0}={}) {
    const phase=t*cycle/4;
    const flicker=0.12*Math.sin(phase*6)+0.085*Math.cos(phase*13)+0.024*Math.sin(phase*23);
    const size=0.795+power*0.28;
    const cottage=visible.includes('cabin');
    shelter.visible=!cottage;
    Object.entries(patches).forEach(([name,obj])=>{
      obj.visible=visible.includes(name);
      const scale=lastBuild===name ? ease(growth)+0.19*Math.sin(Math.PI*growth) : 1;
      obj.scale.setScalar(scale);
    });
    lights.forEach((s,i)=>{
      s.visible=patches.lights.visible;
      s.material.opacity=0.63+0.28*Math.sin(phase*2+i);
    });
    markers.forEach((s,i)=>{
      s.visible=i<days;
      s.position.y=0.44+0.08*Math.sin(phase*2+i*0.9);
      s.material.opacity=0.76+0.24*Math.cos(phase*4+i);
    });
    light.intensity=cottage ? 2.8:1.5;
    light.position.x=1.6;
    windowGlow.material.opacity=(cottage?0.68:0.36)+flicker/2;
    patches.boat.position.y=-0.65+0.039*Math.sin(phase*2);
    patches.boat.rotation.z=Math.cos(phase*2)*0.049;
    patches.rabbit.position.y=0.07+0.19*Math.max(0,Math.sin(phase*2))**16;
    top.rotation.set(-0.31+Math.sin(phase*2)*0.041-joy*0.13,0.085*Math.sin(phase)+0.179+wind*0.07,
      Math.cos(phase*2)*0.046+(thinking?0.13:0)+0.14*joy);
    top.position.y=0.47+Math.sin(phase*2)*0.038;
    hero.position.y=0.137+joy*0.46;
    const blink=clamp(1-Math.abs(t%4-2.27)*9);
    eyes.forEach(eye=>{eye.scale.y=1-0.98*blink;});

    flying.visible=!!flight;
    if(flight){
      flying.position.copy(flight);
      flying.rotation.set(0.23,0.82+t*2,t*3);
    }
    skewer.visible=ash.visible=toast!==null;
    if(toast!==null) {
      skewer.position.set(1.22+0.09*Math.sin(t*5),1.96+0.09*Math.cos(t*3),1.74);
      marsh.rotation.y=phase*2;
      marsh.material.color.copy(white).lerp(gold,toast);
      ash.position.copy(skewer.position);
    }
    warm.intensity=(7.4+flicker*7)*size;
    glow.material.opacity=(0.467+flicker)*size;
    glow.scale.setScalar(4.5*size);
    heart.material.opacity=0.66+flicker;
    tongues.forEach(({mesh,position:p,base},k)=>{
      for(let i=0;i<p.count;i++){
        const j=i*3, y=base[j+1];
        const bend=0.094*Math.sin(y*4-phase*4+k)+0.054*Math.sin(phase*6+k)+0.27*wind;
        p.setXYZ(i,base[j]+bend*y*y,y*(1+0.088*Math.sin(phase*6+k)+0.067*Math.cos(phase*11-k)),
          base[j+2]+0.066*Math.cos(phase*5+k+y*3)*y);
      }
      p.needsUpdate=true;
      mesh.scale.set(1+power*0.14,size,1);
    });
    for(let i=0;i<particles.count;i++){
      const a=phase+i*5.31, f=(i*0.793+t*(1+i%3)/4)%1;
      if(i<30){
        dot.position.set(1+Math.cos(a*2)*(0.29+0.47*f)+wind*f,0.86+f*2.35*size,1.12+Math.sin(a));
        const r=(0.011+0.025*(i%4)/3)*(1-f*f);
        dot.scale.set(r,r*1.74,r);
      }else if(i<40){
        dot.position.set(4.32*Math.sin(i*173)+0.25*Math.sin(a),1.51+0.83*Math.sin(a*2),0.5+Math.cos(a));
        dot.scale.setScalar(0.023+0.016*Math.cos(a*3));
      }else {
        dot.position.set(5.2*Math.sin(i*93)+0.14*Math.sin(a),-0.66,4.76*Math.cos(i*13.4)+0.28+Math.sin(a)*0.19);
        dot.scale.set(0.14+Math.cos(a*2)*0.11,0.016,0.046);
      }
      dot.updateMatrix();
      particles.setMatrixAt(i,dot.matrix);
    }
    particles.instanceMatrix.needsUpdate=true;
    renderer.render(scene,camera);
  }
  function resize() {
    const pixels=Math.min(1000,Math.round(canvas.clientWidth*Math.min(2,window.devicePixelRatio || 1)));
    if (pixels>0) renderer.setSize(pixels,Math.round(pixels*h/w),false);
  }
  return {
    draw,resize,
    dispose(){
      dispose(scene);
      background.dispose();
      renderer.dispose();
    },
  };
}
