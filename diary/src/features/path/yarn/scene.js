import {
  CatmullRomCurve3, CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Scene, Shape,
  ShapeGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';
import { makeBall, twill } from './ball.js';
import { makeHoop } from './hoop.js';

const tau=2*Math.PI;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);

// Из свободного витка нить выходит к пяльцам. Под натяжением петля
// выпрямляется, а при отмене восстанавливается вместе со стежками.
function makeThread(map) {
  const count=82, sides=8;
  const nodes=Array.from({length:11},(_,i)=>new Vector3(i,0,0));
  const path=new CatmullRomCurve3(nodes);
  const tube=new TubeGeometry(path,count,.035,sides);
  const thread=new Mesh(tube,new MeshStandardMaterial({map,roughness:.9}));
  thread.frustumCulled=false;
  const {position,normal,uv}=tube.attributes;
  const prev=new Vector3(), pos=new Vector3(), dir=new Vector3(), across=new Vector3(), up=new Vector3();
  function stretch(start,end,tension,time,drawn,color) {
    thread.material.color.set(color);
    const loop=1-tension, rise=.04*Math.sin(time*2.7);
    nodes[0].copy(start);
    nodes[1].set(start.x+.16,start.y+.08,.78);
    nodes[2].set(-.49,-.19+.23*tension,1.08);
    nodes[3].set(-.26,-.53+.53*tension,1.03);
    nodes[4].set(.07,-.63+.64*tension,.89);
    nodes[5].set(.13,-.30+.35*tension+rise,.85);
    nodes[6].set(-.12*loop+.2*tension,-.18+.28*tension+rise,.73);
    nodes[7].set(-.19*loop+.25*tension,-.45+.50*tension,.62);
    nodes[8].set(.105+.23*tension,-.82+.8*tension,.58);
    nodes[9].set(.5,end.y-.26*loop,.42);
    nodes[10].copy(end);
    let distance=0;
    for(let i=0;i<=count;i++) {
      const t=drawn+(1-drawn)*i/count;
      path.getPoint(t,pos);
      if(i) distance+=pos.distanceTo(prev);
      prev.copy(pos);
      path.getTangent(t,dir);
      across.set(-dir.y,dir.x,0).normalize();
      up.crossVectors(dir,across);
      for(let j=0;j<=sides;j++) {
        const a=tau*j/sides, c=Math.cos(a), s=Math.sin(a);
        const x=across.x*c+up.x*s,y=across.y*c+up.y*s,z=up.z*s;
        const k=i*(sides+1)+j, r=.041-.011*tension;
        position.setXYZ(k,pos.x+x*r,pos.y+y*r,pos.z+z*r);
        normal.setXYZ(k,x,y,z);
        uv.setX(k,distance*6);
      }
    }
    position.needsUpdate=normal.needsUpdate=uv.needsUpdate=true;
    thread.visible=drawn<.999;
  }
  return {thread,stretch};
}

function sparkles(scene) {
  const star=new Shape();
  star.moveTo(0,1);
  star.quadraticCurveTo(.12,.12,.8,0);
  star.quadraticCurveTo(.12,-.12,0,-1);
  star.quadraticCurveTo(-.12,-.12,-.8,0);
  star.quadraticCurveTo(-.12,.12,0,1);
  const shape=new ShapeGeometry(star,4);
  const gold=new MeshBasicMaterial({color:'#ffdc83'});
  const cream=new MeshBasicMaterial({color:'#fff1cc'});
  const stars=[[-2.15,.88],[-.35,1.05],[.16,.45],[2.26,.71],[2.17,-.87],[-2.19,-.76],
    [-.59,-1.04],[.18,-1.14],[.5,.96],[.06,1.15],[-1.85,1.13],[2.29,-.16]];
  const fixed=stars.map(([x,y],i)=>{
    const mesh=new Mesh(i<5?shape:new CircleGeometry(1,8),i%3?gold:cream);
    mesh.position.set(x,y,-1.2);
    scene.add(mesh);
    return mesh;
  });
  const burst=new Group();
  for(let i=0;i<8;i++) burst.add(new Mesh(shape,i%2?gold:cream));
  scene.add(burst);
  return (time,tip,power)=>{
    fixed.forEach((s,i)=>s.scale.setScalar((i<5 ? .09 : .024)*(1+.24*Math.cos(2.4*time+i))));
    burst.visible=power>.005;
    if(!burst.visible)return;
    burst.position.copy(tip);
    burst.children.forEach((s,i)=>{
      const a=i*2.4,r=(.18+.039*i)*(1-.32*power);
      s.position.set(Math.sin(a)*r,Math.cos(a)*r,.4);
      s.scale.setScalar((.038+i*.009)*power);
      s.rotation.z=power*.7;
    });
  };
}

export function makeScene(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!gl) return null;
  const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new Scene(), camera=new OrthographicCamera(-2.51,2.51,1.39,-1.39,.1,30);
  camera.position.z=10;
  const main=new DirectionalLight(0xfff2d8,2.24);
  main.position.set(-4,7,5);
  const rim=new DirectionalLight(0xffdef5,1.6);
  rim.position.set(1,3,-4);
  scene.add(new HemisphereLight(0xfff4ff,0xd7b5ee,1.47),main,rim);
  const hoop=makeHoop(), map=twill(), ball=makeBall(map);
  const {thread,stretch}=makeThread(map);
  const stars=sparkles(scene);
  scene.add(ball.group,hoop.group,thread);
  function shadow() {
    const mesh=new Mesh(new CircleGeometry(1,48),new MeshBasicMaterial({color:'#160e32',opacity:.43,transparent:true}));
    scene.add(mesh);
    mesh.position.set(0,-1.015,-1.4);
    return mesh;
  }
  const left=shadow(),right=shadow(),tip=new Vector3();
  return {
    resize(width,height) {
      renderer.setSize(width,height,false);
    },
    draw(rows,time,pull=0,spin=0,hoopOnly=false) {
      // В квадратном окне сразу ставим пяльцы в центр. Стежки растут по rows.
      const progress=hoopOnly ? 1 : rows.at(-1)?.to ?? 0;
      const done=ease(clamp((progress-.92)/.08));
      const tension=Math.min(1,pull+done);
      ball.group.position.x=-1.24+.09*pull;
      const start=ball.wind(progress,progress*18+spin+.074*Math.sin(1.86*time));
      const fade=ease(clamp((progress-.90)/.058));
      hoop.group.position.set(1.24*(1-done),-.032,0);
      hoop.group.rotation.set(-.055,.15*(1-done),(-.075+.024*Math.sin(time*1.35)+.05*pull)*(1-done));
      hoop.group.scale.setScalar(.96+.15*done+.025*pull);
      hoop.update(rows);
      hoop.group.localToWorld(tip.copy(hoop.tip));
      left.position.x=ball.group.position.x;
      left.scale.set(.85*(1-progress),.145*(1-progress),1);
      right.position.x=hoop.group.position.x;
      right.scale.set(.74,.105,1);
      stretch(start,tip,tension,time,fade,rows.at(-1)?.color ?? '#ff838e');
      stars(time,tip,pull);
      renderer.render(scene,camera);
    },
    dispose() {
      const resources=new Set();
      scene.traverse(o=>{
        if (!o.isMesh) return;
        resources.add(o.geometry);
        resources.add(o.material);
        if(o.material.map) resources.add(o.material.map);
        if (o.isInstancedMesh) o.dispose();
      });
      resources.forEach(o=>o.dispose());
      renderer.dispose();
    },
  };
}
