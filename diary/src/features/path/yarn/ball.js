import {
  CatmullRomCurve3, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MeshStandardMaterial, RepeatWrapping, SphereGeometry, TubeGeometry, Vector3,
} from 'three';

const tau = 2*Math.PI;
const turns = ['#d54952','#ff9263','#ab3855','#f07672','#eda54a','#c44556','#54cabc',
  '#e95861','#ffac75','#b75891','#e75159','#fd9680','#ffc354','#ef5368','#48b9b6',
  '#fb7e61','#ffbd5d','#fc6a78','#ee4760'];

// Три свитые пряди и мелкие волокна. Фактура повторяется вдоль трубок.
export function twill() {
  const size=96, pixels=new Uint8Array(size*size*4);
  for (let v=0,i=0; v<size; v++) for (let u=0; u<size; u++) {
    const twist=(u+v*3)*tau/size;
    const seam=(1+Math.cos(twist))*.5;
    const fuzz=Math.sin(131*u+11*v)*Math.cos(73*v+u);
    const value=220+22*seam-62*(1-seam)**7+fuzz*21+11*Math.sin(twist*9);
    pixels[i++]=pixels[i++]=pixels[i++]=Math.min(255,value);
    pixels[i++]=255;
  }
  const map=new DataTexture(pixels,size,size);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function winding(index,radius,loose,map) {
  const laps=loose ? 2 : 4;
  const phase=index*2.39;
  const nodes=[];
  for(let i=0;i<=laps*48;i++) {
    const t=i/(laps*48), angle=tau*t*laps+phase;
    const z=(t-.5)*.49 + .21*Math.sin(angle*2+phase) + (loose ? .22*Math.cos(angle*3):0);
    const lift=loose ? .17*Math.pow(.5+.5*Math.cos(angle*3+phase),3) : .014*Math.sin(angle*3);
    const r=radius*Math.sqrt(1-z*z)+lift;
    nodes.push(new Vector3(r*Math.cos(angle),r*Math.sin(angle),radius*z));
  }
  const path=new CatmullRomCurve3(nodes);
  const segments=laps*64;
  const tube=new TubeGeometry(path,segments,loose ? .049 : .058,9);
  const uv=tube.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*path.getLength()*6);
  const strand=new Mesh(tube,new MeshStandardMaterial({color:turns[index],map,roughness:.92}));
  strand.rotation.set(1.05+.6*Math.sin(index*1.72),.34*Math.cos(phase),phase,'ZXY');
  strand.updateMatrix();
  return {strand,path,segments};
}

export function makeBall(map) {
  const group=new Group();
  const core=new Mesh(new SphereGeometry(.53,36,22),new MeshStandardMaterial({color:0xb83f50,roughness:1}));
  group.add(core);
  const layers=turns.map((_,i)=>{
    const band=winding(i,.55+i*.024,i>=turns.length-3,map);
    group.add(band.strand);
    return band;
  });
  const point=new Vector3();
  // Снимаем реальные витки от свободного конца. Разворот возвращает их на место.
  function wind(progress,roll) {
    const count=Math.max(0,(1-progress)*layers.length);
    const active=Math.max(0,Math.ceil(count)-1);
    for(let i=0;i<layers.length;i++) {
      const {strand,segments}=layers[i];
      strand.visible=i<count;
      if (!strand.visible) continue;
      const n=Math.min(segments,Math.ceil((count-i)*segments));
      strand.geometry.setDrawRange(0,n*9*6);
    }
    const last=layers[active];
    last.path.getPointAt(Math.min(1,count-active),point);
    point.applyMatrix4(last.strand.matrix);
    group.rotation.set(.19*Math.sin(roll),.24*Math.cos(roll*.6),-roll,'ZXY');
    const scale=Math.pow(1-progress,.37);
    group.scale.setScalar(scale);
    group.visible=count>.001;
    group.position.y=-1+(.592+.024*count)*scale;
    return group.localToWorld(point);
  }
  return {group,wind};
}
