// Узел открывает одну часть разговора, включая зависимые от ответа уточнения.
export const chapters = [
  ['Тема', 'topic'],
  ['Событие', 'place', 'event'],
  ['Первая мысль', 'thought', 'evidence'],
  ['Чувство', 'feel', 'sense', 'then'],
  ['Что важно', 'wish'],
  ['Мой шаг', 'action', 'now'],
];

export function chapter(step) {
  return step ? chapters.findIndex(([, ...keys]) => keys.includes(step.id)) : chapters.length;
}

export function puzzleSeed(run, path) {
  // Другая история даёт другой расклад. Возврат к той же истории воспроизводит его.
  let seed = run;
  for (const id of path) {
    for (const ch of id + '|') seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  }
  return seed;
}

export function cordColors(rows) {
  const tones = ['#ff606e', '#38d6c6', '#ffbc48', import.meta.env?.BASE_URL === '/test/' ? '#ff83aa' : '#bd8bff', '#8ee750', '#61b1ff'];
  const primary = rows.at(-1)?.color ?? tones[0];
  const rgb = color => [1,3,5].map(i => parseInt(color.slice(i,i+2),16));
  const channels = rgb(primary);
  const distance = tone => rgb(tone).reduce((sum,n,i) => sum + (n-channels[i])**2, 0);
  const closest = tones.reduce((a,b) => distance(a) < distance(b) ? a : b);
  return [primary,...tones.filter(tone => tone !== closest)];
}

export function award(moves, goal) {
  return moves <= goal ? 3 : moves <= goal + 2 ? 2 : 1;
}

// Контур на ткани в координатах пялец. Вышиваем от нижнего угла по часовой стрелке.
export const outline = [
  [0,-.753],
  [-.395,-.41,-.85,-.015,-.778,.322],
  [-.69,.744,-.237,.798,0,.375],
  [.237,.798,.69,.744,.778,.322],
  [.85,-.015,.395,-.41,0,-.753],
];

// Приближаем каждую кривую 30 отрезками. Через каждые 10 ставим точку
// для пальца. Рисуем только ту часть шва, которую прошёл игрок.
function trace() {
  const points=[outline[0]];
  for(const [bx,by,cx,cy,dx,dy] of outline.slice(1)) {
    const [ax,ay]=points.at(-1);
    for(let i=1;i<=30;i++) {
      const t=i/30, u=1-t;
      const at=(a,b,c,d)=>u**3*a+3*u*u*t*b+3*u*t*t*c+t**3*d;
      points.push([at(ax,bx,cx,dx),at(ay,by,cy,dy)]);
    }
  }
  return points.map(([x,y])=>[150+120*x,153.5-120*y]);
}
const contour=trace();
export const seam=contour.filter((_,i)=>i%10===0);
export const stitchesTo=count=>contour.slice(0,Math.max(0,1+(count-1)*10)).join(' ');
