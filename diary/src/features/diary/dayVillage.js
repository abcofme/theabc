import {
  CanvasTexture, Color, Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// From the same little set, a change of season, light and roof paint for each cover.
const skies = {
  cocoa: ['#ff8368','#ffebac','#c64d35'],
  clock: ['#124277','#f9956e','#aa243c',true],
  post: ['#2d7abd','#ffdba2','#b94532'],
  pine: ['#156b76','#f3e590','#a83038'],
  moon: ['#0f3162','#4087ad','#287788',true],
  rink: ['#219cce','#fee2ad','#dd4532'],
  citrus: ['#f7954b','#ffefad','#138881'],
  day: ['#32b9da','#fff1ac','#e85837'],
  night: ['#0b2f52','#167479','#ca5028',true],
};

function texture(draw, width=128, height=width) {
  const canvas = document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  return map;
}

export function softSpot() {
  return texture(ctx => {
    // Gaussian falloff for a small out-of-focus light or contact shadow.
    const pixels=ctx.createImageData(128,128);
    pixels.data.fill(255);
    for(let i=0;i<128*128;i++) {
      const r2=((i%128-63.5)**2+(Math.floor(i/128)-63.5)**2)/4096;
      pixels.data[i*4+3]=255*Math.exp(-4.3*r2)*(1-r2**3);
    }
    ctx.putImageData(pixels,0,0);
  });
}

export function spot(parent,map,x,y,z,w,h,color,opacity,ground=false) {
  const material = new MeshBasicMaterial({map,color,transparent:true,opacity,depthWrite:false});
  const mesh = new Mesh(new PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);
  if (ground) mesh.rotation.x=-Math.PI/2;
  parent.add(mesh);
  return mesh;
}

function skyTexture(zenith, horizon, night) {
  return texture((ctx,w,h)=>{
    // Sky and halo are baked once into the environment, independent of DPR.
    const x=night ? 368 : 328, y=night ? 94 : 126;
    const pixels=ctx.createImageData(w,h);
    const top=new Color(zenith).convertLinearToSRGB();
    const bottom=new Color(horizon).convertLinearToSRGB();
    const air=new Color();
    const halo=new Color('#fff6b8').convertLinearToSRGB();
    for(let j=0;j<h;j++) {
      const row=top.clone().lerp(bottom,Math.min(1,j/(h*.59)));
      for(let i=0;i<w;i++) {
        const d2=(i-x)**2+(j-y)**2;
        const light=night?1/(1+d2/430):1/(1+d2/4300);
        air.copy(row).lerp(halo,light);
        const k=(j*w+i)*4;
        pixels.data[k]=255*air.r;
        pixels.data[k+1]=255*air.g;
        pixels.data[k+2]=255*air.b;
        pixels.data[k+3]=255;
      }
    }
    ctx.putImageData(pixels,0,0);
    ctx.beginPath();
    ctx.arc(x,y,night ? 18 : 28,0,2*Math.PI);
    ctx.fillStyle='#fffdcf';
    ctx.fill();
    if (night) {
      for(let i=1;i<68;i++) {
        ctx.beginPath();
        ctx.arc((i*179)%w,(i*i*31)%176,.6+(i%5)*.23,0,2*Math.PI);
        ctx.fill();
      }
    }
  },512,320);
}

// Bake the paint and transforms of all static objects into two buffers. Rounded
// roofs, tree branches and individual baubles need no separate draw calls.
function batch(scene,lit) {
  const parts=[];
  function paint(geometry,color,x,y,z,rz=0,ry=0) {
    geometry.rotateZ(rz).rotateY(ry).translate(x,y,z);
    if(geometry.index) geometry=geometry.toNonIndexed();
    const c=new Color(color);
    const n=geometry.attributes.position.count;
    const rgb=new Float32BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++)rgb.setXYZ(i,c.r,c.g,c.b);
    geometry.setAttribute('color',rgb);
    parts.push(geometry);
  }
  function orb(x,y,z,w,h,d,c,rz=0) {
    paint(new SphereGeometry(1,14,10).scale(w,h,d),c,x,y,z,rz);
  }
  function box(x,y,z,w,h,d,c,rz=0,ry=0) {
    paint(new RoundedBoxGeometry(w,h,d,1,Math.min(.075,w*.33,h*.33,d*.33)),c,x,y,z,rz,ry);
  }
  function finish() {
    const material=lit ? new MeshStandardMaterial({roughness:.83,vertexColors:true})
      : new MeshBasicMaterial({vertexColors:true});
    scene.add(new Mesh(mergeGeometries(parts),material));
    for (const g of parts) g.dispose();
    parts.length=0;
  }
  return {orb,box,paint,finish};
}

export function village(scene,texture,design,dark) {
  const winter=!!design;
  const [sky,light,paint,night]=skies[design] || skies[dark?'night':'day'];
  scene.background=skyTexture(sky,light,night);
  const {orb,box,paint:form,finish}=batch(scene,true);
  const glow=batch(scene,false);
  const snow=night?'#96b5dc':'#e2f6ff';
  const blue=night?'#5785ad':'#94c9e6';
  const grass=night?'#46826c':'#a6d853';
  const bank=winter?snow:grass;
  const ground=-1.87;
  const cloud=night?'#648ca6':'#fff5cf';
  for(const [x,y,size] of [[-2.85,.88,.84],[1.68,1.22,.58],[4.3,.52,1.03]]) {
    for(const [p,q,r] of [[-.67,-.05,.46],[.02,.08,.63],[.66,0,.39],[1,-.06,.3]]) {
      glow.orb(x+p*size,y+q*size,-7.2,size*r*1.25,size*r*.67,.22,cloud);
    }
  }
  const ridge=night?'#27526b':winter?'#76b8c2':'#58ad94';
  const far=night?'#437494':winter?'#b0d8dd':'#8fc99a';
  for(const [x,h,r] of [[-5,2.4,2.4],[-2,1.55,2],[.6,2.17,2.24],[3,1.92,1.8],[5.3,2.4,2.4]]) {
    glow.orb(x,-2.36,-6,r,h,.7,far);
    glow.orb(x-.7,-2.27,-5,r*1.08,h*.82,.6,ridge);
  }
  orb(0,ground-1.42,0,11,1.42,10,bank);
  orb(-3.9,-2.18,-2.4,3.8,1,3,winter?blue:'#77b43b');
  orb(3.55,-2.35,-2.8,4,1.17,2.95,bank);
  orb(-4.55,-2.37,1.7,2.8,.89,2,bank);
  orb(4.55,-2.05,2.5,2.9,.73,1.9,bank);

  function fir(x,y,z,height,decorated=false) {
    const top=height*.4;
    box(x,y+.28,z,height*.11,.67,height*.1,'#6f3a29');
    for(let i=0;i<3;i++) {
      const r=height*(.279-i*.048), base=y+height*(.11+i*.224);
      const skirt=(a,b,c,color)=>{
        const profile=[[0,0],[.7,0],[.93,.035],[1,.1],[.96,.17],[.72,.38],[.47,.65],[.28,.9],[.16,.975],[0,1]];
        form(new LatheGeometry(profile.map(([u,v])=>new Vector2(u*a,v*b)),14),color,x,c,z);
      };
      skirt(r,top,base,['#126c60','#138371','#23a481'][i]);
      if (winter) skirt(r*.86,top*.89,base+top*.24,snow);
      if(decorated && winter) for (let k=0;k<4;k++) {
        const angle=(k-1.5)*.72+(i%2 ? .28 : -.13);
        const size=.07+((i+k)%2)*.025;
        const tint=['#f03827','#ffe23c','#ff9941','#fdbc1e'][(k+i)%4];
        orb(x+Math.sin(angle)*r*.94,base+.14+Math.cos(angle)*.06,z+Math.cos(angle)*r*.94,size,size,size,tint);
      }
    }
  }
  fir(-2.66,-1.62,-3.3,2.43);
  fir(-1.32,-1.95,-3.4,1.7);
  fir(1.63,-1.75,-3.15,2.24);
  fir(4.4,-1.78,-3.7,4.52);
  fir(-4.35,-1.55,-1.45,4.72,true);
  fir(-5.1,-1.65,.4,3.14);
  fir(4.9,-1.7,.0,2.93,true);

  // Small chalet with a rounded gable and luminous panes.
  const X=3.12,Z=-1.54;
  const wood='#a54f27', beam='#77381d', window='#ffe680';
  box(X,-.72,Z,2,1.44,1.6,wood);
  box(X,-.05,Z,1.42,1.42,1.58,wood,Math.PI/4);
  for(let i=0;i<6;i++) box(X,-1.3+.217*i,Z+.79,2,.22,.11,i%2?wood:'#b95c30');
  box(X+.63,.72,Z-.14,.39,1.15,.42,beam);
  box(X+.63,1.27,Z-.14,.55,.18,.53,paint);
  if(winter) orb(X+.63,1.38,Z-.14,.31,.116,.34,snow);
  for(const s of [-1,1]) {
    const a=-s*Math.PI/4;
    box(X+s*.615,.38,Z,2.01,.27,2.13,paint,a);
    box(X+s*.615,.38,Z+1.04,2.04,.19,.16,beam,a);
    if(winter) box(X+s*.65,.55,Z,2.09,.24,2.28,snow,a);
    const px=X+s*.61;
    box(px,-.62,Z+.87,.53,.63,.1,beam);
    glow.box(px,-.62,Z+.93,.4,.51,.06,window);
    box(px,-.62,Z+.99,.047,.55,.06,beam);
    box(px,-.62,Z+.99,.44,.052,.06,beam);
    box(px,-.96,Z+.93,.64,.105,.23,bank);
    spot(scene,texture,px,-.62,Z+1.02,1.34,1.4,'#ffb32a',night ? .64 : .32);
  }
  box(X,-.94,Z+.86,.57,1.12,.21,'#293f49');
  box(X,-.93,Z+.93,.45,1.03,.15,'#2d7e78');
  orb(X+.13,-.96,Z+1.026,.061,.061,.06,'#ffb538');
  orb(X,.22,Z+.84,.32,.32,.1,beam);
  glow.orb(X,.22,Z+.89,.245,.245,.1,window);
  box(X,.22,Z+1,.05,.48,.034,beam);
  box(X,.22,Z+1,.48,.05,.034,beam);
  if(winter) {
    orb(X-.79,-1.43,-.32,.68,.26,.56,snow);
    orb(X+.82,-1.44,-.21,.6,.34,.62,snow);
  }
  // Lamp and fence in the foreground frame the character.
  for(const side of [-1,1]) {
    box(side*4,-1.13,.97,2.66,.19,.13,wood,side*.12);
    if(winter)box(side*4,-1.015,.97,2.67,.09,.16,snow,side*.12);
    for(let i=0;i<4;i++) {
      const px=side*(2.94+.635*i);
      box(px,-1.42+.1*i,1,.26,1.04,.25,beam,.06*side);
      if(winter)orb(px,-.9+.1*i,1,.18,.11,.17,snow);
    }
  }
  const x=-3.19;
  box(x,-.98,1.31,.125,1.89,.12,'#275057');
  box(x,-.07,1.31,.61,.12,.58,'#21404b');
  glow.box(x,.25,1.31,.43,.59,.39,'#ffdf67');
  for(const s of [-1,1])box(x+s*.218,.25,1.49,.051,.63,.06,'#194552',-s*.1);
  orb(x,.59,1.31,.42,.18,.36,'#285761');
  if(winter)orb(x,.66,1.31,.377,.128,.35,snow);
  orb(x,.817,1.31,.098,.105,.1,paint);
  spot(scene,texture,x,.25,1.58,2.06,2.06,'#ffbf35',.46);
  spot(scene,texture,x,.25,1.59,.78,.91,'#fff3a3',.79);

  for(let side of [-1,1])for(let i=0;i<6;i++) {
    const px=(2.12+.6*i)*side,py=-2.08+i*.072;
    orb(px,py,2,.56,.27+.065*(i%3),.65,winter?snow:'#6fba47');
    if(i>1 && i<5) {
      orb(px-.12,py+.29,2.33,.16,.29,.135,'#22845a',.61);
      orb(px+.14,py+.28,2.26,.14,.24,.14,'#39904c',-.67);
      orb(px,py+.24,2.47,.115,.115,.115,winter?'#fa3e29':'#ffaf17');
    }
  }
  finish();
  glow.finish();

  const smoke=new Group();
  smoke.position.set(X+.63,1.43,Z-.13);
  const puff=new SphereGeometry(1,12,8);
  for(let i=0;i<4;i++) {
    smoke.add(new Mesh(puff,new MeshBasicMaterial({color:'#fff8e6',transparent:true,depthWrite:false})));
  }
  scene.add(smoke);
  return time=>{
    smoke.children.forEach((sphere,i)=>{
      const p=(time*.33+i/4)%1;
      sphere.position.set(p*.49+Math.sin(time*1.6+3*p)*.09,p*1.58,0);
      sphere.scale.setScalar(.06+.21*p);
      sphere.material.opacity=Math.sin(p*Math.PI)*.52;
    });
  };
}
