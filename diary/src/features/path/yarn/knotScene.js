import {
  BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, DirectionalLight, Float32BufferAttribute,
  Group, HemisphereLight, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  OrthographicCamera, PlaneGeometry, Scene, SphereGeometry, TorusGeometry, TubeGeometry,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { twill } from './ball.js';

const width=360, height=276, tau=2*Math.PI;
const step=2, sides=8;

// A single vertex-coloured mesh per button, socket or ball. The curved edges
// catch the same light as the yarn, even when the button is rotated.
function tint(geometry,color) {
  const pos=geometry.attributes.position;
  const rgb=new Float32BufferAttribute(new Float32Array(pos.count*3),3);
  const c=new Color(color);
  for(let i=0;i<pos.count;i++) rgb.setXYZ(i,c.r,c.g,c.b);
  return geometry.setAttribute('color',rgb);
}

function profile(points,segments=40) {
  const path=points.map(([r,z])=>new Vector2(r,z));
  const lathe=new LatheGeometry(path,segments).rotateX(Math.PI/2);
  const colors=points.map(([, ,color])=>new Color(color));
  const rgb=new Float32BufferAttribute(new Float32Array(lathe.attributes.position.count*3),3);
  for(let i=0;i<rgb.count;i++) {
    const c=colors[i%colors.length];
    rgb.setXYZ(i,c.r,c.g,c.b);
  }
  return lathe.setAttribute('color',rgb);
}

function makeButton() {
  const parts=[profile([
    [10,-3,0x939393],[11.3,-1,0xc0c0c0],[11.4,1,0xeeeeee],[10.7,2.4,0xffffff],
    [9.5,2.9,0xffffff],[8.6,2.4,0xe3e3e3],[8.1,1.3,0xb0b0b0],[7,1,0xcccccc],[0,1.1,0xe2e2e2],
  ])];
  for(const x of [-3,3]) for(const y of [-3,3]) {
    parts.push(profile([[2.5,1.15,0xc6c6c6],[2,1.55,0xffffff],[1.65,1.24,0x383838],
      [0,1.18,0x292929]],14).translate(x,y,0));
  }
  return mergeGeometries(parts);
}

function makeSocket() {
  return profile([
    [14.9,0,0x854431],[14.5,1.3,0xf2a342],[13.2,2,0xffdb83],[12.5,1.7,0xffc756],
    [11.8,1,0xaf5e33],[11.3,.8,0x402547],[10.8,-1,0x1a102f],[9,-1.7,0x160d29],[0,-1.7,0x221738],
  ]);
}

function makeBall() {
  const pieces=[tint(new SphereGeometry(19.35,32,20),0xa5a5a5)];
  // Equal angular spacing keeps the wraps close together near the poles.
  for(const [radius,angle,tilt,offset,count,color] of [
    [17.9,.23,-.31,0,8,0xdedede], [18.95,-.85,-.31,-8.6,4,0xf1f1f1], [20,.64,.37,9.1,3,0xffffff],
  ]) {
    for(let i=0;i<count;i++) {
      const y=radius*Math.sin((offset+(i-(count-1)/2)*4.8)/radius);
      const r=Math.sqrt(radius*radius-y*y);
      const turn=new TorusGeometry(r,2.59,9,40).rotateX(Math.PI/2)
        .translate(0,y,0).rotateX(tilt).rotateZ(angle+.012*i);
      const uv=turn.attributes.uv;
      const repeats=Math.round(tau*r/7);
      for(let j=0;j<uv.count;j++) uv.setX(j,uv.getX(j)*repeats);
      pieces.push(tint(turn,color));
    }
  }
  return mergeGeometries(pieces);
}

// Trim the same helix at the desired length rather than stretching its pitch
// or rebuilding the tube as a ball moves.
function makeHelix() {
  const segments=Math.ceil(Math.hypot(width,height)/step);
  const nodes=Array.from({length:segments+1},(_,i)=>{
    const x=i*step, angle=tau*x/29;
    return new Vector3(x,2.58*Math.sin(angle),2.58*Math.cos(angle));
  });
  const tube=new TubeGeometry(new CatmullRomCurve3(nodes),segments,3.03,sides);
  const uv=tube.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*segments*step/7);
  return tube;
}

export function makeKnotScene(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl) return null;
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  const scene=new Scene();
  const camera=new OrthographicCamera(0,width,height,0,.1,420);
  camera.position.z=300;
  const key=new DirectionalLight(0xfff1de,2.44);
  key.position.set(-4,7,6);
  const rim=new DirectionalLight(0xffe6fc,1.35);
  rim.position.set(5,2,-3);
  scene.add(key,rim,new HemisphereLight(0xfff4ff,0xd5bbec,1.47));

  const resources=new Set();
  function keep(resource) {
    resources.add(resource);
    return resource;
  }
  const map=keep(twill());
  const ball=keep(makeBall()), button=keep(makeButton()), socket=keep(makeSocket());
  const hole=keep(new MeshStandardMaterial({vertexColors:true,roughness:.7}));
  const highlight=keep(hole.clone());
  highlight.color.multiplyScalar(1.7);
  const helix=keep(makeHelix());
  const disc=keep(new CircleGeometry(1,36)), strip=keep(new PlaneGeometry(1,1));
  const shadow=keep(new MeshBasicMaterial({color:0x100821,transparent:true,opacity:.48,depthWrite:false}));

  function add(geometry,material) {
    const mesh=new Mesh(geometry,material);
    scene.add(mesh);
    return mesh;
  }

  function newPair(index) {
    const wool=keep(new MeshStandardMaterial({map,vertexColors:true,roughness:.95}));
    const cord=keep(new MeshStandardMaterial({map,roughness:.94}));
    const clay=keep(new MeshStandardMaterial({vertexColors:true,roughness:.68}));
    const anchor=add(button,clay), tip=add(ball,wool);
    const anchorShadow=add(disc,shadow), tipShadow=add(disc,shadow), threadShadow=add(strip,shadow);
    const rope=new Group();
    const tube=keep(new BufferGeometry().setIndex(helix.index));
    for(const [name,attribute] of Object.entries(helix.attributes)) tube.setAttribute(name,attribute);
    for(let i=0;i<3;i++) {
      const strand=new Mesh(tube,cord);
      strand.rotation.x=tau*i/3;
      rope.add(strand);
    }
    scene.add(rope);
    anchor.rotation.z=index*.9+.35;
    const elements=[anchor,tip,anchorShadow,tipShadow,threadShadow,rope];

    return (start,end,color,lifted,solved,scale,front)=>{
      for(const element of elements) element.visible=!!start && scale>0;
      if(!start || !scale) return;
      const dx=end.x-start.x, dy=start.y-end.y, length=Math.hypot(dx,dy);
      const angle=Math.atan2(dy,dx);
      const z=front ? 164 : lifted ? 80 : 8+index*12;
      wool.color.set(color).multiplyScalar(1.16);
      cord.color.copy(wool.color);
      clay.color.set(color).multiplyScalar(1.1);
      rope.position.set(start.x,height-start.y,z);
      rope.rotation.z=angle;
      rope.scale.set(1,scale,scale);
      tube.setDrawRange(0,Math.round(length/step)*sides*6);
      threadShadow.position.set(start.x+dx/2+1,height-start.y+dy/2-3,z-6);
      threadShadow.rotation.z=angle;
      threadShadow.scale.set(length,12.3*scale,1);

      anchor.position.set(start.x,height-start.y,front ? 180 : 94);
      anchor.scale.setScalar(scale);
      anchorShadow.position.set(start.x+scale,height-start.y-2*scale,anchor.position.z-4);
      anchorShadow.scale.setScalar(12.1*scale);
      tip.position.set(end.x,height-end.y,front ? 210 : lifted ? 180 : 130);
      tip.rotation.z=index*.97+(lifted ? .25 : 0)-(end.roll || 0);
      tip.scale.setScalar((lifted ? 1.1 : 1)*scale);
      tipShadow.position.set(end.x+2*scale,height-end.y-(lifted ? 9 : 4)*scale,tip.position.z-25);
      tipShadow.scale.setScalar((lifted ? 23 : 21.8)*scale);
      wool.emissive.copy(wool.color).multiplyScalar(lifted ? .18 : solved ? .08 : 0);
    };
  }

  const slots3d=[], pairs=[];
  function draw({slots,fixed,tips,colors,lift=-1,hover=-1,solved=false,strand,scale=1}) {
    while(slots3d.length<slots.length) slots3d.push(add(socket,hole));
    while(pairs.length<fixed.length) pairs.push(newPair(pairs.length));
    slots3d.forEach((mesh,i)=>{
      const p=slots[i];
      const occupies=q=>Math.hypot(p.x-q.x,p.y-q.y)<3;
      mesh.visible=!!p && !fixed.some(occupies) && !tips.some((q,j)=>j!==lift && occupies(q));
      if(!mesh.visible) return;
      mesh.position.set(p.x,height-p.y,-3);
      mesh.scale.setScalar((i===hover ? 1.34 : 1)*scale);
      mesh.material=i===hover ? highlight : hole;
    });
    pairs.forEach((update,i)=>update(fixed[i],tips[i],colors[i],i===lift,solved,
      i===strand ? 1 : scale, i===strand && scale<1));
    renderer.render(scene,camera);
  }

  function resize(w,h) {
    renderer.setSize(w,h,false);
  }

  function dispose() {
    resources.forEach(item=>item.dispose());
    renderer.dispose();
    // Каждый узел создаёт новую сцену. Не исчерпываем лимит контекстов в WebView.
    if(!gl.isContextLost()) renderer.forceContextLoss();
  }
  return {resize,draw,dispose};
}
