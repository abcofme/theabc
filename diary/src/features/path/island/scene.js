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
  for(let i=0;i<6;i++) {
    const fuel=make(log,1+0.17*Math.sin(i),0.38,1+0.16*Math.cos(i));
    fuel.rotation.set(0.13,i*cycle/6,0.55);
    fuel.scale.x=1.36;
  }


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

  // Each part of the reflection adds a rib of warm paper to the lantern.
  // Its colour follows the selected feeling, and the light follows the player's gesture.
  const lantern=put(new Group());
  const lampBase=make(({tube,round})=>{
    tube(0x76361c,0,0.015,0,0.46,0.065,0.46);
    tube(0xf6a42f,0,0.1,0,0.4,0.035,0.4);
    round(0xffda73,0,0.15,0,0.24,0.18,0.24);
  },0,0,0,lantern);
  const canopy=make(({tube,round})=>{
    tube(0xfba627,0,0.01,0,0.41,0.049,0.41);
    tube(0x994120,0,0.08,0,0.33,0.044,0.33);
    round(0xffc643,0,0.16,0,0.1);
  },0,0,0,lantern);
  const paper=Array.from({length:6},(_,i)=>{
    const r=0.37+0.12*Math.sin((i+0.5)*Math.PI/6);
    const panel=put(new Mesh(new SphereGeometry(1,16,8),new MeshBasicMaterial()),0,0.225+0.164*i,0,lantern);
    panel.scale.set(r,0.153,r);
    return panel;
  });
  const lampAura=sprite(0xffac55,0,0,0,2,0.65);
  // A light for each saved moment on the island's garland (six most recent).
  const memories=Array.from({length:6},(_,i)=>{
    const u=(i+1)/7;
    const x=u*6.28-3.1, y=2.57-0.81*Math.sin(u*Math.PI)-0.25*u;
    const group=make(({tube})=>{
      tube(0xf5a333,0,0.2,0,0.055,0.105,0.055);
      tube(0x883b18,0,0.12,0,0.145,0.035,0.145);
      tube(0x883b18,0,-0.15,0,0.125,0.035,0.125);
    },x,y,-0.9);
    const bulb=put(new Mesh(new SphereGeometry(1,10,8),new MeshBasicMaterial()),0,0,0,group);
    bulb.scale.set(0.144,0.173,0.144);
    return {group, bulb, light:sprite(0xffe297,x,y,-0.65,1.08,0.68)};
  });
  const trail=Array.from({length:10},(_,i)=>sprite(0xffe297,0,0,0,0.94-i*0.063,0.91-i*0.064));
  const bead=put(new Mesh(new SphereGeometry(0.13,10,8),new MeshBasicMaterial({color:0xfff6c1})),0,0,0);
  const paperGold=new Color(0xffb54c), paperLight=new Color(0xfff5ac);
  const tone=new Color();
  function draw(t, {visible=[], days=1, power=0, joy=0, lastBuild=null, growth=1, wind=0,
    level=3, memories:past=[], color='#ffce67', bands=0, progress=0, arc=1, release=0, kept=false, aiming=false}={}) {
    const phase=t*cycle/4;
    const flicker=0.12*Math.sin(phase*6)+0.085*Math.cos(phase*13)+0.024*Math.sin(phase*23);
    const size=0.37+level*0.14+power*0.26+(aiming ? 0.18 : 0);
    tone.set(color);
    const drift=ease(release);
    const lx=2.78+(kept ? -2.44*drift : -1.32*drift);
    const ly=0.14+0.033*Math.sin(phase*2)+(kept ? 3.53*drift : -0.79*drift+0.67*Math.sin(release*Math.PI));
    const lz=1.81+(kept ? -3.17:2.31)*drift;
    lantern.position.set(lx,ly,lz);
    lantern.rotation.z=0.055*Math.cos(phase*2);
    lantern.scale.setScalar(1+power*0.16-(kept ? 0.41:0.19)*drift);
    lampBase.rotation.y=phase;
    canopy.position.y=0.18+bands*0.164;
    paper.forEach((piece,i)=>{
      piece.visible=i<bands;
      piece.material.color.copy(paperGold).lerp(tone,0.72).lerp(paperLight,0.4+0.4*Math.cos((i-2.5)*1.12));
    });
    lampAura.position.set(lx,ly+0.2+0.085*bands,lz+0.44);
    lampAura.material.color.copy(tone);
    lampAura.scale.setScalar((1.45+bands*0.21+power)*(1-drift*0.48));
    lampAura.material.opacity=0.53+0.1*Math.sin(phase*2);
    trail.forEach((s,i)=>{
      const u=arc-i*0.021;
      s.visible=arc<1 && u>=0;
      if(!s.visible)return;
      s.material.color.copy(tone);
      s.position.set(1+1.78*u,1.14+Math.sin(u*Math.PI)*1.59+(0.164*bands-0.8)*u,1.25+u*0.71);
    });
    bead.visible=arc<1;
    bead.position.copy(trail[0].position);
    memories.forEach(({group,bulb,light},i)=>{
      const tint=past[i+(kept?1:0)];
      group.visible=light.visible=!!tint;
      if (!tint) return;
      group.rotation.z=0.15*Math.sin(phase*2+i);
      bulb.material.color.set(tint);
      light.material.color.set(tint);
    });
    const cottage=visible.includes('cabin');
    shelter.visible=!cottage;
    Object.entries(patches).forEach(([name,obj])=>{
      obj.visible=visible.includes(name);
      const scale=lastBuild===name ? ease(growth)+0.19*Math.sin(Math.PI*growth) : 1;
      obj.scale.setScalar(scale);
    });
    lights.forEach((s,i)=>{
      s.visible=patches.lights.visible;
      s.material.opacity=(i/13<progress ? 0.91:0.25)+0.12*Math.sin(phase*2+i);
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
      Math.cos(phase*2)*0.046+(aiming?0.22:0)+0.14*joy);
    top.position.y=0.47+Math.sin(phase*2)*0.038;
    hero.position.y=0.137+joy*0.46;
    const blink=clamp(1-Math.abs(t%4-2.27)*9);
    eyes.forEach(eye=>{eye.scale.y=1-0.98*blink;});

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
