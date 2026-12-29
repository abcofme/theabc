import {
  CircleGeometry, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera,
  RingGeometry, Scene, Shape, WebGLRenderer,
} from 'three';
import { clayKit, lightScene, makeFrog } from './clay';
import { WIDTH, HEIGHT } from './motion';

const sin = 0.665;
const cos = Math.sqrt(1 - sin*sin);
const place = (mesh,x,y,h=0) => mesh.position.set(x-WIDTH/2, h, (y-HEIGHT/2)/sin);
const leafColors = [0x33b574, 0x66b849, 0x21b3a5, 0x80b934];

function leafForm() {
  const shape = new Shape();
  const notch = 0.115;
  shape.moveTo(0.13,0);
  shape.absarc(0,0,1,notch,2*Math.PI-notch,false);
  shape.lineTo(0.13,0);
  const geo = new ExtrudeGeometry(shape, { curveSegments: 26, depth:0.065, bevelSize:0.044, bevelThickness:0.054, bevelSegments:4 });
  geo.rotateX(-Math.PI/2);
  return geo;
}

function petals(ball,x,y,z,size,color) {
  for (let layer=0;layer<=1;layer++) {
    for(let i=0;i<7;i++) {
      const a=i/7*2*Math.PI+layer*0.52;
      const r=size*(0.5-layer*0.19);
      ball(layer ? 0xffc7cf : color, x+Math.sin(a)*r,y+size*(0.16+layer*0.15),z+Math.cos(a)*r,
        size*0.25,size*0.16,size*(0.55-layer*0.16),0,0.42+layer*0.3,a);
    }
  }
  ball(0xffaf26,x,y+size*0.45,z,size*0.25);
  ball(0xffe994,x,y+size*0.55,z,size*0.158);
}

function lily(scene, cluster, leaf, index) {
  const root = new Group();
  scene.add(root);
  const material = new MeshStandardMaterial({ color: leafColors[index], roughness:0.65 });
  const base = new Mesh(leaf, material);
  base.rotation.y = index === 0 ? 2.45 : index === 1 ? 1.98 : 0.72;
  root.add(base);
  const disk = (geometry, color, y, opacity) => {
    const obj = new Mesh(geometry, new MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false }));
    obj.rotation.x = -Math.PI/2;
    obj.position.y = y;
    root.add(obj);
    return obj;
  };
  const contact = disk(new CircleGeometry(1.05,48), 0x082949, -0.07, 0.44);
  contact.position.z = 0.053;
  disk(new CircleGeometry(1.11,48), 0x072444, -0.09, 0.17);
  const edge = disk(new RingGeometry(1.035,1.074,52), 0xffed96, 0.07, 0);
  const ring = disk(new RingGeometry(1.13,1.146,52), 0x97eaff, -0.04, 0.6);
  cluster(root, ball => {
    for (let v=0; v<10; v++) {
      const a = base.rotation.y + (v+0.5)*Math.PI*0.2;
      ball(0x87cf62, Math.cos(a)*0.51, 0.115, -Math.sin(a)*0.51, 0.011, 0.01, 0.36, 0, 0, a+Math.PI/2);
    }
    for (const [x,z,r] of [[-0.65,0.43,0.068],[-0.48,0.58,0.034],[0.69,0.36,0.042]]) {
      ball(0x95ead3,x,0.14,z,r,r*0.71,r);
      ball(0xfcffe8,x-r*0.25,0.14+r*0.62,z+r*0.15,r*0.25);
    }
    if (index!==3) petals(ball,index===0 ? 0.35 : -0.35,0.14,-0.73,0.268,index===1 ? 0xff7191 : 0xff77bc);
  });
  return { root, ring, material, edge };
}

function shoreline(scene, cluster) {
  // Shared batches of clay grasses, cattails, water lilies and distant leaves.
  cluster(scene, ball => {
    for(const [x,y,r] of [[0.08,4.14,0.52],[0.76,3.54,0.26],[1.08,3.81,0.16],[9.65,3.81,0.49],
      [8.78,4.05,0.31],[9.97,8.94,0.68],[0.21,9.21,0.82],[1.15,9.68,0.45],[8.65,9.56,0.45],
      [2.77,10.64,0.35],[7.49,10.21,0.19],[8.16,9.22,0.22],[2.17,8.97,0.24],[9.61,8.16,0.23]]) {
      const z = (y-HEIGHT/2)/sin;
      ball(0x113554,x-5,-0.095,z+0.07,r*1.04,0.064,r*0.87);
      ball(0x26806b,x-5,0,z,r,0.095,r*0.84);
      if (r>0.42) petals(ball,x-5,0.18,z,0.66*r,0xf25596);
    }
    for (const s of [-1,1]) {
      for(let i=0;i<29;i++) {
        const x=s*(4.68 - i*0.083);
        const z=7.24 + i*0.077+Math.sin(7*i)*0.53;
        const h=0.73+0.37*Math.cos(i*1.29);
        ball(i%3===0?0x309578:i%2 ? 0x195775 : 0x116c67, x,0.21,z,0.21,h,0.19,Math.sin(i*3.47)*0.91);
      }
      for(let i=0;i<3;i++){
        const x=s*(4.81-i*0.31);
        const h=2.06-i*0.36;
        const z=6.18+i*0.46;
        ball(0x447841,x,0.7,z,0.047,h,0.047,-0.15*s);
        ball(0x9b5134,x+s*0.2,h+0.05,z,0.127,0.43,0.127,-0.15*s);
      }
      for (let i=0;i<6;i++) {
        const x = s*(4.42 - i*0.44), z=8.06+i*0.22;
        ball(0x0d4356,x,0,z,0.58,0.19,0.48);
        if (i%2===0) petals(ball,x,0.2,z,0.38,0xed5294);
      }
    }
  });
  const flecks = cluster(scene, ball => {
    for(let i=1;i<76;i++) {
      const x=Math.sin(i*129.34)*5;
      const y=2.6+(i*0.841%8.78);
      ball(i%3===0 ? 0xf6b95d : 0x86babc, x, -0.05, (y-HEIGHT/2)/sin, i%4*0.042+0.026,0.013,0.019);
    }
  });
  return flecks;
}

export function lake3d(canvas, context) {
  const renderer = new WebGLRenderer({ canvas, context, alpha:true, antialias:true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-WIDTH/2,WIDTH/2,HEIGHT/2,-HEIGHT/2,0.1,70);
  camera.position.set(0,30*sin,30*cos);
  camera.lookAt(0,0,0);
  lightScene(scene);
  const cluster = clayKit();
  const leaf = leafForm();
  const lilies = [0,1,2,3].map(i => lily(scene,cluster,leaf,i));
  const flecks = shoreline(scene,cluster);
  const frog = makeFrog(cluster);
  const shadow = new Mesh(new CircleGeometry(1,36),new MeshBasicMaterial({ color:0x122a30, transparent:true, opacity:0.28 }));
  shadow.rotation.x = -Math.PI/2;
  scene.add(frog.root,shadow);
  const gold = new Color(0xffba24);
  const colors = leafColors.map(c=>new Color(c));
  function resize() {
    const width = Math.min(960,Math.round(canvas.clientWidth*Math.min(2,window.devicePixelRatio || 1)));
    if (width && canvas.width !== width) renderer.setSize(width,Math.round(width*HEIGHT/WIDTH),false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  function draw({ pads, frog:body, air, turn, press, look, aim, time, golden }) {
    pads.forEach(({x,y,radius,id},i) => {
      const { root, ring, edge, material } = lilies[i];
      root.visible = radius>0.01;
      if (!root.visible) return;
      const beat = Math.sin(time*2.35+id*4);
      const aimed = aim===id;
      place(root,x,y,0.027*beat);
      root.rotation.x = beat*0.026;
      root.scale.set(radius,1,radius);
      ring.scale.setScalar(1+beat*0.032);
      ring.material.opacity = id===golden ? 0.95 : 0.32 - beat*0.19;
      material.color.copy(colors[id]).lerp(gold, id===golden ? 1 : aimed ? 0.55 : 0);
      edge.material.opacity = aimed || id===golden ? 1 : 0;
    });
    place(frog.root,body.x,body.y,body.height+0.17);
    frog.pose(time,air,turn,press,look);
    place(shadow,body.x,body.y,0.176);
    shadow.scale.set(1.1-air*0.4,0.85-air*0.36,1);
    shadow.material.opacity = 0.3-0.2*air;
    flecks.position.x=0.12*Math.sin(time*2);
    renderer.render(scene,camera);
  }
  function dispose() {
    observer.disconnect();
    const resources = new Set();
    scene.traverse(obj => {
      if (obj.isInstancedMesh) resources.add(obj);
      if (obj.geometry) resources.add(obj.geometry);
      if (obj.material) resources.add(obj.material);
    });
    resources.forEach(o => o.dispose());
    renderer.dispose();
  }
  return {draw,dispose};
}
