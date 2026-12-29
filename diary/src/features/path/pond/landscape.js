// Paint the distant bank once. The foreground and the reflections move independently.
export function paintLake(canvas) {
  canvas.width = 1000;
  canvas.height = 1160;
  const c = canvas.getContext('2d');
  let seed = 752;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const ellipse = (x,y,w,h,color) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,Math.PI*2);
    c.fill();
  };
  const rect = (x,y,w,h,color) => {
    c.fillStyle = color;
    c.fillRect(x,y,w,h);
  };
  const poly = (color,...points) => {
    c.beginPath();
    points.forEach(([x,y]) => c.lineTo(x,y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  const glow = (x,y,r,color) => {
    const light = c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0, color);
    light.addColorStop(1, 'transparent');
    ellipse(x,y,r,r,light);
  };
  const gradient = (from,to,stops) => {
    const g = c.createLinearGradient(0,from,0,to);
    stops.forEach(([k,color]) => g.addColorStop(k,color));
    return g;
  };
  rect(0,0,1000,260,gradient(0,260,[[0,'#343072'],[0.4,'#9156a8'],[0.75,'#fe948e'],[1,'#ffcb87']]));
  for(let i=0;i<80;i++) {
    const r=rand()*2.2;
    ellipse(rand()*1000,rand()*155,r,r,'#fff6dbb0');
  }
  for (const [x,y,w] of [[250,108,115],[746,122,142],[130,69,92],[605,94,64],[522,164,119]]) {
    ellipse(x,y,w,6,'#ffb9b348');
    ellipse(x-27,y-7,w*0.52,10,'#ffc4b135');
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(443,112,171,'#ffad6099');
  glow(443,112,81,'#ffae5780');
  c.restore();
  ellipse(443,112,54,54,'#fff6c2');
  ellipse(432,97,35,33,'#fffad3');
  const hill = (color,points) => poly(color,[-4,263],...points,[1004,263]);
  hill('#b76699',[[0,120],[222,188],[302,159],[451,216],[565,164],[694,193],[855,112],[1000,157]]);
  hill('#784583',[[0,150],[122,123],[275,189],[348,173],[501,233],[721,148],[807,160],[1000,124]]);
  hill('#563975',[[0,160],[222,187],[370,226],[580,241],[802,171],[1000,113]]);
  const tree = (x,y,h,color) => {
    rect(x-h*0.025,y-h*0.47,h*0.05,h*0.47,color);
    for(let i=0; i<3; i++){
      const r=h*(0.14+i*0.034);
      const top=y-h+h*i*0.2;
      poly(color,[x,top],[x+r,top+h*0.49],[x,top+h*0.52],[x-r,top+h*0.49]);
    }
  };
  for (let i=0; i<78; i++) {
    const x=rand()*1030;
    const h=(33+rand()*133)*Math.abs(x-451)/520;
    tree(x,248,h,'#442e64');
  }
  const water = gradient(248,1160,[[0,'#e58d9d'],[0.08,'#9b69a1'],[0.26,'#575997'],[0.53,'#284984'],[0.84,'#176480'],[1,'#164763']]);
  rect(0,248,1000,912,water);
  // Distant boathouse
  ellipse(795,248,227,22,'#202856');
  ellipse(861,226,137,24,'#402953');
  rect(821,137,22,55,'#492d50');
  rect(734,166,135,74,'#7c3b4e');
  poly('#aa5143',[728,236],[728,170],[773,132],[817,169],[817,236]);
  poly('#472544',[704,180],[770,112],[851,112],[892,180],[827,180],[771,133],[721,185]);
  poly('#ef7a51',[701,180],[770,109],[853,109],[858,115],[772,117],[708,184]);
  rect(813,187,59,7,'#4e233e');
  for (let x of [742,777,833]) {
    rect(x-3,186,26,34,'#442241');
    rect(x,190,20,27,'#ffd366');
    rect(x+9,190,3,27,'#9c4938');
    rect(x,200,20,3,'#9c4938');
    c.save(); c.globalCompositeOperation='lighter'; glow(x+10,201,52,'#ff973667'); c.restore();
  }
  ellipse(769,161,9,9,'#ffd970');
  for (const [x,h] of [[668,173],[701,119],[944,242],[890,116],[998,185]]) tree(x,259,h,'#21204b');
  for (let i=0; i<40; i++) {
    const x=580+rand()*452;
    ellipse(x,247,11+rand()*42,4+rand()*17,'#20214a');
  }
  for (let i=0;i<200;i++) {
    const d=rand()**2;
    const x=445+(rand()-0.5)*(70+415*d);
    c.globalAlpha=0.84*(1-d);
    ellipse(x,250+d*342,rand()*68,1+rand()*3,'#ffcf89');
    ellipse(x+360,268+d*174,rand()*43,rand()*3,'#ff995e');
  }
  c.globalAlpha=1;
  for(let i=0;i<390;i++) {
    const x=rand()*1000,y=252+rand()*900;
    ellipse(x,y,rand()*49+2,1.1+rand()*2.7,i%2 ? '#81dfff21' : '#1c164913');
  }
  ellipse(38,251,260,30,'#221b49');
  for (let i=0; i<14; i++) tree(i*22,253,(272-i*16)*(0.55+rand()*0.55),'#1c1e49');
  for(let i=0;i<60;i++) {
    const x=rand()*235;
    ellipse(x,245+rand()*20,14+rand()*43,15+rand()*21,i%2?'#212754':'#19214b');
  }
  for(let i=0;i<26;i++) {
    const x=rand()*230,y=208+rand()*60;
    glow(x,y,11,'#ffd2635a');
    ellipse(x,y,2,2,'#ffd378');
  }
  // Mirror the deep blue of the two banks on the water.
  for(let i=0;i<95;i++) {
    const x=rand()*350,d=rand();
    const y=275+d*(300-x*0.72);
    ellipse(x-42,y,58,rand()*6,'#28265840');
    ellipse(1130-x,y,72,rand()*6,'#26245a4a');
  }
}
