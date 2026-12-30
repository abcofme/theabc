import { SIZE, preview } from './blocks.js';

// Both the canvas and its controls use board cells as units. The first
// column begins at x=0 on the inner grid, after the rounded rim.
export const stage = { width:8.6, height:13.28, top:2.4, trayY:9.66 };
export const trayX = slot => (slot-1)*stage.width/3;
export const pieceScale = piece => Math.min(.61, 2.08/Math.max(piece.w,piece.h));

export function cellUnderPointer(event,rect) {
  return {
    x:(event.clientX-rect.left)*SIZE/rect.width,
    y:(event.clientY-rect.top)*SIZE/rect.height,
  };
}

// A finger holds the piece above its tip. Near the upper edge taper the
// lift so the top row remains easy to reach. A mouse holds its centre.
export function locate(cells,piece,point,touch) {
  const x=point.x-piece.w/2;
  const lift=touch ? Math.min(1.05+piece.h*.35,Math.max(0,point.y*.52)) : 0;
  const y=point.y-piece.h/2-lift;
  const maxX=SIZE-piece.w, maxY=SIZE-piece.h;
  const clamp=(n,max)=>Math.min(max,Math.max(n,0));
  const nearestX=clamp(Math.round(x),maxX), nearestY=clamp(Math.round(y),maxY);
  const position={x:nearestX,y:nearestY};
  if(point.x<-.28 || point.x>SIZE+.28 || point.y<-.3 || y>maxY+.86) {
    return {x,y,target:null};
  }
  let target=preview(cells,piece,nearestX,nearestY) && position;
  // A soft edge snap compensates for small finger deviations. An occupied
  // cell cannot move the piece to an arbitrary gap elsewhere on the board.
  if(!target && touch) {
    let best=.83;
    for(let i=nearestX-1;i<=nearestX+1;i++) {
      for(let j=nearestY-1;j<=nearestY+1;j++) {
        const d=Math.hypot(i-clamp(x,maxX),j-clamp(y,maxY));
        if(d<best && preview(cells,piece,i,j)) {
          target={x:i,y:j};
          best=d;
        }
      }
    }
  }
  return {x,y,target};
}

// Any square in a gap is tappable. Only consider placements covering it.
// Prefer a full line, then align the top-left filled square with the tap.
export function anchor(cells,piece,index) {
  if(cells[index]!==null)return null;
  let best=null, lines=-1;
  for(const [dx,dy] of piece.shape) {
    const x=index%SIZE-dx, y=Math.floor(index/SIZE)-dy;
    const move=preview(cells,piece,x,y);
    if(move && (move.lines>lines || (move.lines===lines && (y>best.y || (y===best.y && x>best.x))))) {
      best={x,y};
      lines=move.lines;
    }
  }
  return best;
}

// Проекция центров элементов на сцену сохраняет траекторию и при прокрутке.
export function flightFrom(button, book, area, src) {
  const origin=(button.querySelector('img') ?? button).getBoundingClientRect();
  const end=book.getBoundingClientRect();
  const bounds=area.getBoundingClientRect();
  const left=origin.x+origin.width/2;
  const top=origin.y+origin.height/2;
  return {src, style:{
    left:left-bounds.x, top:top-bounds.y,
    '--dx':(end.x+end.width/2-left)+'px',
    '--dy':(end.y+end.height/2-top)+'px',
  }};
}
