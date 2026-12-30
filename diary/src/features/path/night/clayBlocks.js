import {
  BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, MeshStandardMaterial, RGBAFormat,
} from 'three';

// A soft square rim sampled more closely at the corners. The rings roll
// from the domed face around a slightly pinched waist to the underside.
const quarter = [
  [1,0], [.997,.34], [.98,.625], [.954,.787],
  [.895,.895], [.787,.954], [.625,.98], [.34,.997],
];
const rings = [
  [.141,.269], [.266,.255], [.344,.236], [.396,.212], [.434,.177],
  [.46,.133], [.475,.077], [.478,-.011], [.473,-.115], [.457,-.19],
  [.424,-.237], [.358,-.259], [.188,-.267],
];

function clayShape() {
  const pos=[], uv=[], rgb=[], faces=[];
  const sides=quarter.length*4;
  function vertex(x,y,z) {
    const swell=Math.sin(9*x+2*y)*Math.sin(7*y-3*z);
    const press=Math.exp(-((x+.08)**2*34+(y-.09)**2*19));
    const a=x+.004*Math.sin(7*y+z)+.003*swell;
    const b=.974*y+.151*z+.004*Math.sin(8*x-y);
    pos.push(a,b,z+.005*swell-.01*press*Math.max(0,z*4));
    uv.push(.5+x,.5+y);
    const light=(.98+.19*y-.085*x+.036*swell)*(1-.57*Math.max(0,.14-z)*3);
    const rim=1+.22*Math.exp(-((x+.305)**2*27+(y-.32)**2*160));
    rgb.push(light*rim,light*rim,light*rim);
  }
  vertex(0,0,.273);
  for (const [radius,height] of rings) {
    for(let j=0;j<4;j++) {
      for(const pair of quarter) {
        let [x,y]=pair;
        for(let turn=0;turn<j;turn++) [x,y]=[-y,x];
        vertex(x*radius,y*radius,height);
      }
    }
  }
  const end=1+sides*rings.length;
  vertex(0,0,-.268);
  for(let i=0;i<sides;i++) {
    const next=(i+1)%sides;
    faces.push(0,1+i,1+next);
    for(let j=1;j<rings.length;j++) {
      const k=1+(j-1)*sides;
      faces.push(k+i,k+i+sides,k+next+sides,k+i,k+next+sides,k+next);
    }
    faces.push(end,end-sides+next,end-sides+i);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

// One small linear texture shared by all the pieces. Fine grain and
// partial fingertip whorls become softer on the smaller tray previews.
function grain() {
  const size=128, pixels=new Uint8Array(size*size*4);
  let seed=37;
  for(let i=0;i<size*size;i++) {
    const x=(i%size)/size-.5, y=Math.floor(i/size)/size-.5;
    const u=x-.26+.023*Math.sin(y*9), v=y+.347;
    const d=Math.hypot(u-.18*v,v*.74);
    const ridges=Math.sin(175*d+Math.sin(18*u))*Math.exp(-13*(u*u+(v-.201)**2));
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const value=Math.round(232+13*ridges+10*(seed/2147483648-1));
    pixels.set([value,value,value,255],i*4);
  }
  const map=new DataTexture(pixels,size,size,RGBAFormat);
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

export function clayBlocks() {
  const map=grain();
  const material=new MeshStandardMaterial({
    vertexColors:true, roughness:.43, map, bumpMap:map, bumpScale:.153,
  });
  const colors=['#ffc524','#ff504e','#13dfbf','#91e349','#ff8921','#39b0ff']
    .map(hex=>new Color(hex));
  return {geometry:clayShape(),material,colors};
}
