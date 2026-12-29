// The distant landscape sits beyond the playable shore. Only redraw it at scene creation.
export function horizon(banner) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = banner ? 540 : 1100;
  const g = canvas.getContext('2d');
  g.scale(1.2, canvas.height/1000);
  let seed = 277;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const oval = (x,y,w,h,ink) => {
    g.beginPath();
    g.ellipse(x,y,w,h,0,0,Math.PI*2);
    g.fillStyle = ink;
    g.fill();
  };
  const path = (points,ink) => {
    g.beginPath();
    points.forEach(([x,y])=>g.lineTo(x,y));
    g.fillStyle=ink;
    g.fill();
  };
  const gradient = (top,bottom,stops) => {
    const grad=g.createLinearGradient(0,top,0,bottom);
    stops.forEach(([offset,color])=>grad.addColorStop(offset,color));
    return grad;
  };
  const water = banner ? 238 : 303;
  g.fillStyle=gradient(0,water,[[0,'#1c2265'],[0.27,'#46439e'],[0.6,'#ad649d'],[0.84,'#fb9579'],[1,'#ffb96b']]);
  g.fillRect(0,0,1000,water);
  for (let i=0;i<97;i++) {
    const r=rand()*2.2,x=rand()*1000,y=rand()*229;
    oval(x,y,r,r,'#fffada');
    if(i%8===0) {
      oval(x,y,1,7,'#fffbddbe');
      oval(x,y,7,1,'#fffbdd9a');
    }
  }
  for(const [x,y,w] of [[169,143,168],[397,211,124],[747,126,126],[902,191,100],[290,74,96]]) {
    oval(x,y,w,6,'#ffb1b139');
    oval(x-1,y-6,w*0.52,10,'#ffc1b533');
    oval(x-38,y-13,w*0.18,13,'#ffcbba35');
  }
  const mx=banner ? 529:532, my=banner ? 118:127;
  const moonGlow=g.createRadialGradient(mx,my,35,mx,my,210);
  moonGlow.addColorStop(0,'#ffb45c91');
  moonGlow.addColorStop(1,'#ff935400');
  oval(mx,my,211,211,moonGlow);
  oval(mx,my,banner?41:58,banner?91:62,'#fff4bf');
  oval(mx-4,my-12,banner?32:44,banner?73:47,'#fffad4');
  const ridge=(top,color)=>path([[-1,water+2],...top,[1001,water+2]],color);
  ridge([[0,143],[121,192],[200,164],[414,256],[556,207],[678,261],[938,155],[1001,215]],'#98619b');
  ridge([[0,204],[245,230],[392,278],[474,251],[656,301],[864,222],[944,236],[1001,197]],'#614985');
  g.fillStyle=gradient(water,1000,[[0,'#fa9d8c'],[0.12,'#7061ac'],[0.36,'#303d85'],[0.68,'#175789'],[1,'#102b59']]);
  g.fillRect(0,water,1000,1000-water);
  for(let i=0;i<170;i++){
    const d=rand()**1.45;
    oval(mx+(rand()-0.5)*(129+238*d),water+295*d,rand()*73+1,1+rand()*2,'rgba(255,195,126,'+0.69*(1-d)+')');
  }
  for (let i=0;i<440;i++){
    const x=rand()*1000,y=water+rand()*723;
    oval(x,y,rand()*41+3,rand()*2.4+0.42,i%2 ? '#65bde724':'#10143c24');
  }
  for (const [offset,color] of [[0,'#383675'],[59,'#242759'],[100,'#191943']]) {
    const base=water+offset;
    for(const s of [-1,1]) {
      const w=(s<0?430:190)-offset;
      const origin=s<0 ? 0:1000;
      oval(origin,base,w,26,color);
      for (let i=0;i<60;i++) {
        const d=rand();
        const x=origin-s*d*w;
        const h=(1-d)*(42+rand()*148)+28;
        for(let l=0;l<3;l++) {
          const y=base-(1-l*0.228)*h, r=h*(0.133+l*0.028);
          path([[x-r,y+h*0.58],[x,y],[x+r,y+h*0.58]],color);
        }
        oval(x,base+rand()*88,rand()*54,rand()*8,'#251d5b35');
      }
    }
  }
  for(let i=0;i<25;i++){
    const x=rand()*212, y=water+76+rand()*26;
    oval(x,y,rand()*4+1,2.1,'#ffbc5f');
    oval(x,y+21,rand()*11,2,'#fec94c78');
  }
  return canvas;
}
