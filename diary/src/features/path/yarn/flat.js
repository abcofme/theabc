import { stitches } from './stitches.js';
import atlas from '../../../assets/yarn/stages.webp';

// WebView без WebGL. Используем кадры тех же 3D-моделей, а нить и шов
// строим по живым ответам, как в основной сцене.
export function makeFlat(canvas, invalidate) {
  const ctx=canvas.getContext('2d');
  const sprites=new Image();
  sprites.onload=invalidate;
  sprites.src=atlas;
  function sprite(frame,x,y,s) {
    ctx.drawImage(sprites,frame%4*288,Math.floor(frame/4)*288,288,288,x-s/2,y-s/2,s,s);
  }
  return {
    flat:true,
    resize(w,h) { canvas.width=w;canvas.height=h; },
    draw(rows,time,pull,_spin,hoopOnly=false) {
      if(!sprites.naturalWidth) return;
      const p=rows.at(-1)?.to ?? 0, end=hoopOnly ? 1 : Math.max(0,(p-.92)/.08);
      ctx.setTransform(canvas.width/5.02,0,0,canvas.height/2.78,canvas.width/2,canvas.height/2);
      ctx.clearRect(-2.51,-1.39,5.02,2.78);
      for(const [x,y] of [[-2.15,-.9],[.16,-.6],[2.25,.84],[-.35,-1.04],[2.18,-.78]]) {
        ctx.fillStyle='#ffdc83';
        ctx.font='.22px sans-serif';
        ctx.fillText('✦',x-.09,y);
      }
      const hoopX=1.24*(1-end), scale=.96+end*.15;
      if(!hoopOnly && p<1) sprite(Math.min(14,Math.round(p*15)),-1.24+pull*.09,.03,2.6);
      sprite(15,hoopX,.03,scale*2.6);
      ctx.lineCap=ctx.lineJoin='round';
      ctx.lineWidth=.05*scale;
      let x=hoopX,y=.65,row=0;
      for(let i=0;i<Math.ceil(p*stitches.length);i++) {
        while(rows[row+1] && i>=rows[row].to*stitches.length) row++;
        x=hoopX+stitches[i][0]*scale;
        y=.03-stitches[i][1]*scale;
        ctx.strokeStyle=rows[row].color;
        ctx.beginPath();
        ctx.moveTo(x-.032,y-.04);
        ctx.lineTo(x,y+.046);
        ctx.lineTo(x+.032,y-.04);
        ctx.stroke();
      }
      if(hoopOnly || p>=1) return;
      ctx.strokeStyle=rows.at(-1)?.color ?? '#ff838e';
      ctx.lineWidth=.078;
      ctx.beginPath();
      ctx.moveTo(-1.22,.13+.62*p);
      ctx.bezierCurveTo(-.71,-.25,-.28,.85-pull*.45,.09,.59-pull*.35);
      ctx.bezierCurveTo(.47,-.15,-.59,.23,.06,.77-pull*.53);
      ctx.bezierCurveTo(.47,.98-pull*.39,.45,y,x,y);
      ctx.stroke();
    },
    dispose() { sprites.onload=null; },
  };
}
