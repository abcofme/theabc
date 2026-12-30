import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, Float32BufferAttribute,
  MeshStandardMaterial, SRGBColorSpace, Vector3,
} from 'three';

const tau=Math.PI*2;
const palette=['#ffbd12','#ff5159','#42c8fa','#83e643'];
const outline=[
  Array.from({length:10},(_,i)=>{
    const r=i%2 ? .295:.48;
    return [r*Math.sin(i*tau/10),r*Math.cos(i*tau/10)-.021];
  }),
  [[0,.26],[.235,.376],[.41,.28],[.446,.07],[.33,-.141],[0,-.418],[-.33,-.141],[-.446,.07],[-.41,.28],[-.235,.376]],
  [[0,.451],[.193,.269],[.35,.052],[.373,-.144],[.26,-.345],[0,-.419],[-.26,-.345],[-.373,-.144],[-.35,.052],[-.193,.269]],
  [[0,.26],[.18,.412],[.33,.383],[.412,.2],[.274,0],[.412,-.19],[.342,-.36],[.18,-.412],[0,-.255],
    [-.18,-.412],[-.342,-.36],[-.412,-.19],[-.274,0],[-.412,.2],[-.33,.383],[-.18,.412]],
];

// The eyes and cheeks follow the curved surface, even during a tumble.
function expression(sleep) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const g=canvas.getContext('2d');
  g.fillStyle='white';
  g.fillRect(0,0,256,256);
  const spot=(x,y,r,d,color)=>{
    g.beginPath();
    g.ellipse(x,y,r,d,0,0,tau);
    g.fillStyle=color;
    g.fill();
  };
  const arc=(x,y,r)=>{
    g.beginPath();
    g.arc(x,y,r,.19*Math.PI,.81*Math.PI);
    g.strokeStyle='#302128';
    g.lineWidth=5.1;
    g.lineCap='round';
    g.stroke();
  };
  for (const sign of [-1,1]) {
    const x=128+sign*33;
    spot(x+sign*10,154,12,6,'#ffb19b');
    if(sleep) arc(x,126,9);
    else {
      spot(x,132,7,10,'#231727');
      spot(x-1.6,128,2.4,2.7,'#fffffd');
    }
  }
  arc(128,134,10);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  return map;
}

function form(kind) {
  const curve=new CatmullRomCurve3(outline[kind].map(([x,y])=>new Vector3(x,y,0)),true);
  const sides=48,rings=14;
  const vertices=[],colors=[],uv=[],indices=[];
  const shape=Array.from({length:sides},(_,i)=>curve.getPoint(i/sides));
  const color=new Color(palette[kind]);
  const top=new Color('#ffefb9');
  for (let j=0;j<=rings;j++) {
    const t=j*Math.PI/rings;
    // The shallow front becomes thicker at the rim, like a glazed toy.
    const s=Math.sin(t)**.73, z=.267*Math.sign(Math.cos(t))*Math.abs(Math.cos(t))**.81;
    for(let i=0;i<sides;i++) {
      const x=shape[i].x*s, y=shape[i].y*s;
      vertices.push(x,y,z);
      const c=color.clone().lerp(top,Math.max(0,y)*.33).multiplyScalar(1-.38*Math.pow(s,6));
      colors.push(c.r,c.g,c.b);
      uv.push(.5+x,.5+y);
      if(j<rings) {
        const k=j*sides+i,l=j*sides+(i+1)%sides;
        indices.push(k,l,k+sides,l,l+sides,k+sides);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Give coincident poles one normal, avoiding a pinprick in the gloss.
  const normals=geo.attributes.normal;
  for(let i=0;i<sides;i++) {
    normals.setXYZ(i,0,0,1);
    normals.setXYZ(rings*sides+i,0,0,-1);
  }
  return geo;
}

export function toys() {
  const materials=[false,true].map(asleep=>new MeshStandardMaterial({
    map:expression(asleep),vertexColors:true,roughness:.48,
  }));
  return {shapes:outline.map((_,kind)=>form(kind)),materials};
}
