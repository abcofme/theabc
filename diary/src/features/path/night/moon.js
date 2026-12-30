import {
  BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Raycaster, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
const spline = knots => new CatmullRomCurve3(knots.map(p => new Vector3(...p)), false, 'catmullrom');

function surface(rings, sides, point, shade) {
  const vertices = [], colors = [], indices = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    for (let j = 0; j < sides; j++) {
      const p = point(t, j/sides);
      vertices.push(p.x, p.y, p.z);
      const tint = shade(p, t);
      colors.push(tint.r, tint.g, tint.b);
      if (i < rings) {
        const k = i*sides+j, l = i*sides+(j+1)%sides;
        indices.push(k, k+sides, l, l, k+sides, l+sides);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Each pair of points forms the sides of a padded cross section. The third
// coordinate sets its depth, leaving the points of the moon soft and rounded.
function sculpt(outer, inner, rings, sides, shade) {
  const edge = spline(outer);
  const inside = spline(inner);
  return surface(rings, sides, (t, u) => {
    const p = edge.getPoint(t).lerp(inside.getPoint(t), (1 - Math.cos(u*tau)) / 2);
    p.z *= Math.sin(u*tau);
    return p;
  }, shade);
}

function moonShape() {
  const outer = [
    [-.22,.805,0],[-.61,.71,.22],[-.89,.46,.36],[-.96,.1,.415],
    [-.90,-.27,.42],[-.68,-.57,.4],[-.32,-.76,.36],[.10,-.78,.304],
    [.46,-.68,.243],[.75,-.49,.18],[.94,-.20,.12],[.99,.04,.07],[.95,.11,0],
  ];
  const inner = [
    [-.22,.805,0],[-.10,.66,.22],[-.08,.46,.36],[-.04,.26,.415],
    [.05,.08,.42],[.19,-.05,.4],[.35,-.11,.36],[.49,-.13,.304],
    [.61,-.11,.243],[.72,-.06,.18],[.81,.02,.12],[.89,.09,.07],[.95,.11,0],
  ];
  const amber = new Color('#ff9317'), honey = new Color('#ffdb45');
  return sculpt(outer, inner, 48, 36, p => {
    const shade = Math.min(1, Math.max(0, .31 + p.z * 1.56 + p.y * .75));
    const hatShadow = Math.max(0, p.y - .15*p.x - .32);
    return amber.clone().lerp(honey, Math.max(0,shade-hatShadow*2.7));
  });
}

function paint(geo, color) {
  const rgb = new Color(color);
  const attr = new Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
  for (let i=0; i<attr.count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
  return geo.setAttribute('color', attr);
}

function ball(color, x, y, z, w, h=w, d=w, n=14) {
  const geo = new SphereGeometry(1,n,Math.ceil(n*.68)).scale(w,h,d).translate(x,y,z);
  return paint(geo,color);
}

function batched(parent, mat, parts) {
  const geometry = mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); return g; }));
  for (const part of parts) part.dispose();
  const mesh = new Mesh(geometry, mat);
  parent.add(mesh);
  return mesh;
}

// Project the expression onto the cheek, including the raised sleepy eyelids.
function expression(body, material) {
  const ray = new Raycaster();
  ray.ray.direction.set(0,0,-1);
  function face(x,y) {
    ray.ray.origin.set(x,y,2);
    return ray.intersectObject(body,false)[0].point;
  }
  const details = [];
  const cocoa = '#652814';
  function arc(x,y,w,bend,size) {
    const points = [-1,-.5,0,.5,1].map(t=>face(x+w*t,y+bend*t*t));
    const tube = new TubeGeometry(new CatmullRomCurve3(points),12,size,7);
    details.push(paint(tube,cocoa));
    for (const p of [points[0],points[4]]) details.push(ball(cocoa,p.x,p.y,p.z,size,size,size,8));
  }
  for(const sign of [-1,1]) {
    const cheek=face(-.47+sign*.285,-.092);
    details.push(ball('#ff7a52',cheek.x,cheek.y,cheek.z,.097,.063,.042));
    details.push(ball('#ffae79',cheek.x-.024,cheek.y+.019,cheek.z+.036,.025,.012,.011,8));
    arc(-.47+sign*.17,.025,.085,.043,.027);
  }
  arc(-.47,-.135,.059,.034,.021);
  batched(body,material,details);
}

function cap(body, material) {
  const outer = [[.01,.57,.33],[-.04,.79,.34],[-.29,.99,.31],[-.62,1.06,.244],
    [-.92,1.0,.165],[-1.11,.81,.11],[-1.13,.66,0]];
  const inner = [[-.89,.4,.33],[-.86,.52,.34],[-.82,.64,.31],[-.82,.71,.244],
    [-.9,.75,.165],[-.98,.69,.11],[-1.13,.66,0]];
  const mint = new Color('#63f0cf'), teal = new Color('#08a196');
  const knit = sculpt(outer,inner,42,22,(_,t) => (t*3.1)%1<.37 ? mint : teal);
  const brim = ball('#ffe4a0',0,0,0,.535,.114,.433,22).rotateZ(.2).translate(-.45,.49,0);
  const ribs = [];
  for(let i=0;i<17;i++) {
    const angle=Math.PI*(i+.5)/17;
    ribs.push(ball('#fff1c9',0,0,0,.078,.116,.085,10).rotateZ(-.13)
      .translate(.468*Math.cos(angle),0,.365*Math.sin(angle))
      .rotateZ(.2).translate(-.45,.49,0));
  }
  batched(body,material,[knit,brim,...ribs]);
  const puffs = [ball('#fff6de',0,0,0,.167)];
  for(let i=0;i<8;i++) {
    puffs.push(ball('#fff6de',.111*Math.cos(tau*i/8),.111*Math.sin(tau*i/8),.034,.073,.073,.086,9));
  }
  return batched(body,material,puffs);
}

function sparkle(body, material) {
  const points = [];
  for(let i=0; i<10; i++) {
    const w=i%2 ? .112:.176;
    points.push(new Vector3(w*Math.sin(tau*i/10),w*Math.cos(tau*i/10),0));
  }
  const star = new CatmullRomCurve3(points,true);
  const bright = new Color('#ffe060');
  const shape = surface(12,40,(t,u) => {
    const p=star.getPoint(1-u).multiplyScalar(Math.sin(Math.PI*t));
    p.z=.116*Math.cos(Math.PI*t);
    return p;
  },()=>bright);
  return batched(body,material,[shape]);
}

export function sleepyMoon() {
  const group = new Group();
  const mat = new MeshStandardMaterial({vertexColors:true, roughness:.74});
  const cloud = batched(group,mat,[
    ball('#a6d9f6',.06,-.88,0,1.14,.212,.46,22),
    ball('#e5faff',-.885,-.744,.022,.358,.232,.36,18),
    ball('#d6eefc',-.58,-.768,.144,.423,.297,.372,18),
    ball('#c6ebff',.735,-.709,.023,.383,.312,.362,18),
    ball('#d0f0ff',1.033,-.81,.114,.253,.194,.273,16),
    ball('#f3fcff',-.106,-.782,.26,.47,.241,.335,18),
    ball('#f4fcff',.389,-.777,.238,.354,.266,.38,18),
  ]);
  const body = new Mesh(moonShape(),mat);
  group.add(body);
  expression(body,mat);
  const pom = cap(body,mat);
  const star = sparkle(body,mat);
  function animate(time,rest=0,joy=0) {
    const t=time*1.83;
    const breath=Math.sin(t);
    cloud.scale.y=1+.016*breath;
    body.rotation.z=.032*Math.sin(t*.71)-.10*rest+.09*joy;
    body.position.y=.02*breath-.044*rest+.091*joy;
    body.scale.y=1+.018*breath;
    pom.position.set(-1.09+.025*Math.cos(t),.604+.04*breath+.042*joy,.098);
    star.position.set(.475,.311+.043*Math.sin(t*1.35)+.12*joy,.1);
    star.scale.setScalar(1+.12*Math.sin(t*1.39)+joy*.27);
    star.rotation.z=.21*Math.sin(t*1.12)+joy*.67;
  }
  animate(0);
  return {group,animate};
}
