import {
  CatmullRomCurve3, Color, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial,
  SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const cocoa = '#491b12';
const coral = '#ff4c4a';
const honey = '#ffbf29';
const mint = '#36e6c6';

function tint(geometry, color) {
  geometry.deleteAttribute('uv');
  const rgb = new Color(color);
  const attr = new Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
  for (let i=0; i<attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
  return geometry.setAttribute('color', attr);
}

function oval(color,x,y,z,w,h=w,d=w,n=12) {
  return tint(new SphereGeometry(1,n,Math.ceil(n*.7)).scale(w,h,d).translate(x,y,z),color);
}

function cord(color,points,size,segments) {
  const path = new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
  return tint(new TubeGeometry(path,segments,size,8),color);
}

// Each strand follows a separate arc of the ball. A slight twist gives
// the wraps a raised seam without a texture or extra draw calls.
function wrap(color,offset,angle,radius) {
  const width = Math.sqrt(radius*radius-offset*offset);
  const points = Array.from({length:15},(_,i)=>{
    const t = (i/14-.5)*Math.PI*1.35;
    return [width*Math.sin(t),offset,width*Math.cos(t)];
  });
  const geometry = cord(color,points,.096,40);
  const { position,normal } = geometry.attributes;
  const shades = geometry.attributes.color;
  for (let i=0;i<position.count;i++) {
    const spiral = Math.sin(tau*((i%9)/8*2+Math.floor(i/9)*.26));
    const groove = .005*spiral;
    const facing = position.getX(i)*normal.getX(i)+position.getY(i)*normal.getY(i)+position.getZ(i)*normal.getZ(i);
    const light = .53 + .49*Math.max(0,facing) + .059*spiral;
    shades.setXYZ(i,shades.getX(i)*light,shades.getY(i)*light,shades.getZ(i)*light);
    position.setXYZ(i,position.getX(i)+normal.getX(i)*groove,
      position.getY(i)+normal.getY(i)*groove,position.getZ(i)+normal.getZ(i)*groove);
  }
  return geometry.rotateZ(angle);
}

function heart() {
  const shape = new SphereGeometry(1,28,16);
  const p = shape.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    p.setXYZ(i,x*(.92+.31*y),.78*y+.64*Math.sqrt(Math.abs(x)+.035)-.4,z*.5);
  }
  shape.computeVertexNormals();
  return tint(shape,honey);
}

export function threadGuide() {
  const group = new Group();
  const material = new MeshStandardMaterial({vertexColors:true,roughness:.72});
  function combine(parent,parts) {
    const mesh = new Mesh(mergeGeometries(parts),material);
    for (const part of parts) part.dispose();
    parent.add(mesh);
    return mesh;
  }
  const yarn = [oval('#ff6358',0,0,0,.825,.825,.825,32)];
  for(const sign of [-1,1]) {
    yarn.push(wrap('#d62d37',sign*.61,1.78,.829),
      wrap(coral,sign*.752,1.78,.856));
  }
  yarn.push(
    wrap('#ed3441',.742,-.65,.85), wrap(mint,.59,-.65,.857),
    wrap('#ed3340',.728,.36,.91), wrap(honey,.589,.36,.91), wrap(coral,.432,.36,.91),
    wrap('#ce2333',-.695,.5,.88), wrap('#fa3441',-.54,.5,.88),
    wrap('#df293b',-.743,-.31,.915), wrap(mint,-.596,-.31,.915), wrap(coral,-.43,-.31,.915),
  );
  const eyes = [];
  for(const sign of [-1,1]) {
    const x=sign*.269;
    yarn.push(oval('#ff9973',sign*.412,-.122,.711,.113,.063,.051),
      oval('#ffdbc3',sign*.421-.02,-.102,.756,.029,.015,.013,8));
    eyes.push(oval(cocoa,x,0,.786,.101,.136,.069,16),
      oval('#fffde5',x-.025,.054,.849,.032,.036,.014,8),
      oval('#ffe3bd',x+.033,-.048,.849,.014,.014,.009,8));
  }
  const ball = combine(group,yarn);
  const gaze = combine(ball,eyes);
  const mouth = combine(ball,[
    cord(cocoa,[[-.117,.027,.811],[-.059,-.02,.824],[0,-.038,.826],[.059,-.02,.824],[.117,.027,.811]],.03,12),
    ...[-1,1].map(s=>oval(cocoa,.117*s,.027,.811,.03,.03,.03,8)),
  ]);
  combine(group,[cord(coral,[
    [-.89,-.58,.12],[-1.16,-.6,.15],[-1.26,-.82,.21],[-1.06,-.996,.29],
    [-.53,-.995,.3],[.08,-1.052,.32],[.644,-.94,.28],[.845,-.65,.24],[.858,-.36,.26],
  ],.059,46)]);
  const charm = combine(group,[heart(),oval('#fff19e',-.43,.56,.399,.156,.085,.057)]);
  function animate(time,progress=0,joy=0) {
    const breath = Math.sin(time*2.6);
    ball.position.set(-.206,.012+.021*breath+.042*joy,0);
    ball.rotation.set(.045*Math.cos(time*2.1)-joy*.1,.131+.083*Math.sin(time*1.6),.057*Math.sin(time*2.3)+joy*.125);
    ball.scale.set(1+.02*joy,1+.019*breath-.04*joy,1);
    const blink = Math.max(0,1-Math.abs(time%3.73-2.95)/.102);
    gaze.scale.y = (1-.9*blink)*(1-.29*joy);
    gaze.position.set(.011*Math.sin(time*2.9),.034+.031*joy,0);
    mouth.position.y = -.136+.014*joy;
    mouth.scale.set(1+.28*joy,1+.48*joy,1);
    charm.position.set(.834,-.388+.018*breath,.32);
    charm.rotation.set(0,.224*Math.sin(time*2.7),-.168+.097*Math.sin(time*3.1)+joy*.2);
    charm.scale.setScalar(.19+.096*progress+.031*joy);
  }
  animate(0);
  return {group,animate};
}
