import {
  CanvasTexture, Color, CylinderGeometry, DodecahedronGeometry, Group, InstancedMesh,
  LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// A shared atlas for the soft edges of ground contact shadows and lamp glows.
export function haloTexture() {
  const img = document.createElement('canvas');
  img.width = img.height = 96;
  const g = img.getContext('2d');
  const ink=g.createRadialGradient(48,48,0,48,48,48);
  for(const [at,a] of [[0,1],[0.2,0.78],[0.5,0.34],[1,0]]) ink.addColorStop(at,'rgba(255,255,255,'+a+')');
  g.fillStyle=ink;
  g.fillRect(0,0,96,96);
  return new CanvasTexture(img);
}

// Batch rigid parts by primitive. All dimensions below are radii, except for rounded blocks.
export function tools(texture) {
  const clay=new MeshStandardMaterial({ roughness:0.83 });
  const lamp=new MeshBasicMaterial();
  const shade=new MeshBasicMaterial({ map:texture, transparent:true, depthWrite:false, opacity:0.74 });
  const round = new SphereGeometry(1,16,10);
  const shapes={
    round:[round,clay], pebble:[new DodecahedronGeometry(1,0),clay],
    beam:[new RoundedBoxGeometry(1,1,1,2,0.11),clay],
    tube:[new CylinderGeometry(1,1,2,12),clay],
    pine:[new LatheGeometry([[0,0],[0.78,0],[0.94,0.06],[1,0.18],[0.98,0.29],[0.16,1.66],[0.08,1.72],[0,1.74]].map(p=>new Vector2(...p)),19),clay],
    lamp:[round,lamp], glow:[new PlaneGeometry(1,1),shade],
  };
  return function craft(build) {
    const group=new Group();
    const parts={};
    const draw=kind=>(color,x,y,z,w,h=w,d=w,roll=0,pitch=0,yaw=0)=>{
      const piece=new Object3D();
      piece.position.set(x,y,z);
      piece.rotation.set(pitch,yaw,roll,'YXZ');
      piece.scale.set(w,h,d);
      piece.updateMatrix();
      (parts[kind]??=[]).push([piece.matrix,color]);
    };
    const kit=Object.fromEntries(Object.keys(shapes).map(key=>[key,draw(key)]));
    kit.shadow=(x,z,r,depth=r,y=0.11)=>kit.glow(0x161033,x,y,z,r,depth,1,0,-Math.PI/2);
    build(kit);
    for(const [kind,instances] of Object.entries(parts)) {
      const [geometry,material]=shapes[kind];
      const batch=new InstancedMesh(geometry,material,instances.length);
      instances.forEach(([matrix,color],index)=>{
        batch.setMatrixAt(index,matrix);
        batch.setColorAt(index,new Color(color));
      });
      group.add(batch);
    }
    return group;
  };
}

const pi=Math.PI;
function pine({pine,tube,shadow},x,z,h) {
  shadow(x,z,2.4,1.7);
  tube(0x674035,x,h*0.18,z,0.052*h,h*0.18,0.052*h);
  pine(0x155266,x,h*0.18,z,0.276*h);
  pine(0x086869,x,h*0.37,z,0.234*h);
  pine(0x218274,x,h*0.565,z,0.18*h,0.24*h,0.18*h);
}

function rocks({round,pebble},x,z,r) {
  pebble(0x62728f,x,0.12,z,r,r*0.82,r*0.92,0.4);
  round(0x4e5e7d,x-r*0.72,0.15,z+0.12,r*0.47,r*0.47,r*0.56);
}

function flowers({round,tube},x,z,s,color) {
  tube(0x4d8737,x,0.17*s,z,0.023,0.22*s,0.023);
  round(0x8ac544,x+0.06*s,0.22*s,z,0.16*s,0.05*s,0.07*s,0.54);
  for(let i=0;i<5;i++){
    const a=pi*2*i/5;
    round(color,x+0.091*s*Math.cos(a),(0.43+0.091*Math.sin(a))*s,z,0.081*s);
  }
  round(0xffb52c,x,0.44*s,z+0.052*s,0.072*s);
}

export function land(k) {
  const {round,tube,pebble,shadow,beam}=k;
  shadow(0,0,11.9,10.8,-0.73);
  // A sandy rim and a grassy crown, rounded like a pressed slab of clay.
  tube(0xc98949,0,-0.43,0,4.35,0.28,3.54);
  round(0xffc674,0,-0.39,0,4.58,0.37,3.85);
  tube(0x559644,0,-0.13,0,4.03,0.16,3.46);
  round(0x75b54d,0,-0.16,0,4.29,0.248,3.65);
  round(0x7db84d,0,0.032,0,3.99,0.069,3.21);
  round(0xdba054,0.85,0.08,0.98,1.43,0.031,1.28);
  shadow(1,1,3.1,2.75,0.119);
  shadow(-1.28,0.49,3.06,1.80);
  shadow(-1.75,0.56,0.97,0.76);
  shadow(-0.74,0.52,0.97,0.76);
  for (const s of [-1,1]) shadow(s*3,0.65,3,2.4);
  for (let i=0;i<44;i++) {
    const a=i/44*pi*2, x=Math.sin(a),z=Math.cos(a);
    if(i>11 && i<32) continue;
    const r=0.12+0.1*(1+Math.sin(7*i));
    pebble(i%2 ? 0x728199 : 0x555477,x*4.46,-0.39,z*3.8,r,r*0.9,r*0.86);
  }
  pine(k,-3.15,-0.99,3.77);
  pine(k,-2.14,-2.32,2.79);
  pine(k,-3.94,0.04,2.47);
  pine(k,3.32,-1.08,3.29);
  pine(k,3.89,-0.26,2.03);
  pine(k,2.75,-1.98,2.48);
  for(const s of [-1,1]){
    for (let i=0;i<6;i++) {
      const x=s*(2.89+0.77*Math.sin(2.4*i)),z=-0.13+0.245*i;
      round(i%2?0x2d8950:0x449a42,x,0.21,z,0.4,0.32+0.12*Math.sin(i),0.39);
    }
    rocks(k,s*3.59,1.12,0.34);
    for(let i=0;i<3;i++)flowers(k,s*(3.46-i*0.21),1.39+i*0.2,0.76+0.23*Math.cos(i),i%2?0xffbe28:0xff7c6f);
  }
  // Timber jetty
  for(let i=0;i<7;i++) beam(i%2 ? 0xb5704b : 0xcb8550,-1.32,-0.015,2.71+i*0.31,1.25,0.17,0.3,0,0,0.026*Math.cos(i));
  for (const x of [-1.9,-0.74]) for(const z of [3.18,4.45]){
    tube(0x66383a,x,-0.26,z,0.119,0.51,0.119);
    tube(0xd6884f,x,0.256,z,0.12,0.026,0.12);
    tube(0xeeb671,x,0.111,z,0.13,0.046,0.13);
  }
  for (let i=0;i<5;i++) round(0xe8c384, -1.32+0.18*i,0.086,2.44-i*0.21,0.18,0.066,0.121);
  for(let i=0;i<12;i++){
    const a=pi*i/6;
    const c=[0x675163,0xa18376,0x715f68,0x847280][i%4];
    pebble(c,1+Math.sin(a)*0.9,0.22,0.98+Math.cos(a)*0.8,0.265,0.21,0.266,0.23*i);
  }
  for(const x of [2.4,2.74,3.08])shadow(x,1.79,1,1.4);
  // A mushroom family
  for(const [x,z,r] of [[-2.85,1.44,0.22],[-2.55,1.64,0.14],[0.2,2.54,0.11]]){
    round(0xffedc5,x,0.12+r*0.5,z,r*0.54,r,r*0.5);
    round(0xf45339,x,0.12+r*1.35,z,r*1.05,r*0.72,r*1.04);
    round(0xfff0d7,x-0.18*r,0.12+r*1.76,z+r*0.83,r*0.2);
  }
}

export function log({tube}) {
  tube(0x884022,0,0,0,0.157,0.59,0.157,pi/2);
  for(const s of [-1,1]) {
    tube(0xffaa55,s*0.59,0,0,0.136,0.008,0.136,pi/2);
    tube(0xb86737,s*0.605,0,0,0.076,0.006,0.076,pi/2);
  }
  tube(0x542a26,0,0.111,0.112,0.014,0.47,0.012,pi/2);
}

export function cabin(k) {
  const {beam,round,lamp,shadow}=k;
  shadow(0,0,3.16,2.14);
  beam(0xb66735,0,0.74,0,1.84,1.36,1.58);
  for(let i=0;i<5;i++) beam(0xc98148,0,0.22+i*0.236,0.794,1.88,0.212,0.09);
  beam(0xe58c51,0,1.31,0,1.24,1.24,1.56,pi/4);
  for (const s of [-1,1]) {
    beam(0x962d39,s*0.562,1.644,0,1.736,0.24,2.03,-s*pi/4);
    beam(0xe25339,s*0.563,1.692,0,1.74,0.195,2.04,-s*pi/4);
    beam(0xff8a4c,s*0.569,1.65,1.001,1.721,0.135,0.092,-s*pi/4);
  }
  beam(0x734242,0.59,1.985,-0.27,0.34,0.86,0.4);
  beam(0x442f48,0.59,2.4,-0.27,0.405,0.12,0.46);
  beam(0x693738,-0.369,0.626,0.868,0.583,1.033,0.095);
  round(0xffcd48,-0.19,0.61,0.949,0.051);
  beam(0x5c3036,0.398,0.779,0.88,0.68,0.74,0.083);
  lamp(0xffdc58,0.398,0.779,0.925,0.264,0.274,0.062);
  for(const i of [-1,1]) for(const j of [-1,1]) {
    beam(0xffe675,0.398+i*0.144,0.779+j*0.145,0.94,0.26,0.262,0.048);
  }
  beam(0x79302a,0.398,0.779,0.986,0.052,0.58,0.046);
  beam(0x79302a,0.398,0.779,0.986,0.58,0.052,0.046);
  round(0x843b31,0,1.61,0.806,0.2,0.2,0.048);
  lamp(0xffcf54,0,1.61,0.851,0.146,0.146,0.034);
}

export function tent({beam,lamp,shadow}) {
  shadow(0,0,3,2.45);
  for(const s of [-1,1]){
    beam(0xf5a33e,s*0.48,0.849,0,1.916,0.16,1.91,-s*1.006);
    beam(0x91452e,s*0.42,0.973,0.986,2.32,0.08,0.079,-s*1.006);
    beam(0xffc158,s*0.53,0.539,0.807,0.463,1.046,0.111);
  }
  lamp(0xffc851,0,0.46,0.37,0.48,0.39,0.31);
}

export const decor = {
  flowers(k) {
    for(let i=0;i<14;i++){
      const a=i*0.69, x=i<9 ? -2.29:0.63;
      flowers(k,x+0.68*Math.cos(a),2.19+0.421*Math.sin(3.7*a),0.82+0.33*Math.cos(4*a),[0xff682c,0xff75a1,0xffde45,0xf5deff][i%4]);
    }
  },
  lights({round,lamp}){
    for(let i=0;i<=72;i++){
      const u=i/72;
      const x=u*6.28-3.1,y=2.98-0.81*Math.sin(u*pi)-0.25*u,z=-1.24;
      round(0x553239,x,y,z,0.065,0.022,0.038);
      if(i%6===0) lamp(i%12 ? 0xffae30 : 0xfff6b3,x,y-0.099,z+0.019,0.086,0.118,0.089);
    }
  },
  rabbit({round,shadow}){
    shadow(0,0,1.25,0.95);
    round(0xffdbca,0,0.37,0,0.269,0.36,0.245);
    round(0xfff1de,0,0.691,0.037,0.314,0.289,0.289);
    round(0xaf5546,0,0.696,0.341,0.051,0.035,0.035);
    round(0xfffaf0,0.23,0.247,-0.138,0.144);
    for(const s of [-1,1]){
      round(0xffe9cf,0.127*s,1.08,0,0.104,0.29,0.077,-s*0.18);
      round(0xf88c81,0.127*s,1.095,0.044,0.063,0.224,0.043,-s*0.18);
      round(0x302032,0.132*s,0.76,0.292,0.037,0.052,0.043);
      round(0xffedd6,0.138*s,0.174,0.167,0.13,0.089,0.138);
    }
  },
  boat({round,tube,beam,shadow}){
    shadow(0,0,2.7,1.16,-0.15);
    round(0x84472a,0,0,0,1.13,0.354,0.525);
    round(0xffb65d,0,0.163,0,1.113,0.216,0.531);
    round(0x79402d,0,0.23,0,0.94,0.18,0.412);
    for(const s of [-1,1]){
      beam(0xe8994e,0.36*s,0.425,0,0.238,0.089,0.861);
      tube(0x9d5030,0.11,0.462,0.375*s,0.039,0.908,0.039,pi/2,0,0.301*s);
    }
  },
  tree({round,tube,shadow}){
    shadow(0,0,2,1.77);
    tube(0x70381c,0,0.8,0,0.129,0.8,0.13);
    for(let i=0;i<6;i++) {
      const a=i*1.87;
      round(i%2 ? 0xe94e65 : 0xff9078,0.45*Math.sin(a),1.64+0.23*(i%3),0.31*Math.cos(a),0.565);
    }
  },
  cabin,
};
