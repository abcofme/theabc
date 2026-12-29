import { ChevronLeft, ChevronRight, Crown } from 'lucide-react';
import { useId } from 'react';

export const batchSize = 6;
const paths = [
  [],
  [[180,79]],
  [[98,104],[258,56]],
  [[69,110],[177,47],[289,99]],
  [[49,103],[131,46],[227,112],[309,50]],
  [[46,108],[107,43],[180,116],[250,47],[313,105]],
  [[49,43],[177,43],[306,43],[278,122],[157,122],[44,122]],
];
const sparks = [
  [15,43,2],[346,22,2],[40,149,2],[131,23,2],[126,140,1],[212,35,2],[321,159,1],[242,112,2],
  [21,118,1],[90,13,1],[331,80,2],[102,103,2],[34,58,1],[279,25,1],[303,66,2],[113,77,1],
  [138,108,1],[191,146,1],[229,133,2],[66,79,2],[306,126,1],[146,52,1],[253,28,2],[54,25,1],
];
const shine = 'M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7Z';
const points = 'M28 6 Q32 -2 36 6 L43 18 L57 21 Q64 22 59 29 L49 40 L50 54 Q51 62 44 59 L32 53 L19 59 Q12 62 13 54 L15 40 L5 29 Q0 22 7 21 L21 18Z';

export function StarToken({ number, lit, main }) {
  return <span className="day-star-token" data-lit={lit} data-main={main} aria-hidden="true">
    <svg viewBox="0 0 64 66">
      <path d={points} fill="var(--star-rim)" transform="translate(0 4)" />
      <path d={points} fill="var(--star-fill)" />
      <path d="M10 25 L23 22 Q24 21 29 10 M41 23 L53 25" stroke="#fff9db" opacity=".8" fill="none" strokeWidth="3.6" strokeLinecap="round" />
      {lit && <path transform="translate(52 9) scale(.8)" d={shine} fill="#fff3ab"/>}
    </svg>
    <b>{number}</b>
    {main && <Crown size={24} strokeWidth={2.2} />}
  </span>;
}

function Night({ coords, rows, seen, favorite, complete, related }) {
  const match = coords.filter((_,i)=>related?.entryIds.includes(rows[i].id));
  const pattern = useId();
  return <svg className="day-sky-night" viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <pattern id={pattern} width="89" height="73" patternUnits="userSpaceOnUse">
        <circle cx="7" cy="33" r=".75" fill="#87cbd7"/><circle cx="59" cy="43" r="1.25" fill="#b5ecf2"/>
        <circle cx="31" cy="63" r="1" fill="#ffe2a3"/><circle cx="76" cy="12" r="1.3" fill="#87cbd7"/>
      </pattern>
    </defs>
    <path d="M-5 118Q56 -15 230 -11Q90 -22 31 16T-5 118" fill="#205970"/>
    <path d="M36 193Q344 169 366 -8V193Z" fill="#1e566e"/>
    <path d="M364 73Q326 164 190 190H363Z" fill="#246d79"/>
    <path d="M-1 182V115Q5 153 89 181" fill="#2a7180"/>
    <rect width="360" height="180" fill={`url(#${pattern})`} />
    <g className="sky-sparks">{sparks.map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r}/>)}</g>
    <g fill="#a5ecfa">{[[36,90],[142,134],[329,54],[204,14],[233,88],[96,47],[344,103],[88,157]].map(([x,y])=>
      <path key={x} d={shine} transform={`translate(${x} ${y})`}/>)}</g>
    {rows.length < 5 && <g transform="translate(17 13) rotate(-15 22 22)">
      <path fill="#de8e40" d="M23 4C-8 9 -3 50 26 45Q39 42 43 29Q15 35 23 4"/>
      <path fill="#ffdb78" d="M23 2C-8 7 -3 47 26 42Q39 39 43 26Q15 32 23 2"/>
      <path fill="#fff7c0" d={shine} transform="translate(36 12)"/>
    </g>}
    <g strokeLinecap="round" strokeWidth="3" fill="none" opacity={related ? .16 : 1}>
      {coords.slice(1).map(([x,y],i) =>
        <line key={i} x1={coords[i][0]} y1={coords[i][1]} x2={x} y2={y}
          className={seen.has(rows[i].id) && seen.has(rows[i+1].id) ? 'sky-joined' : 'sky-guide'}/>)}
    </g>
    {match.length>1 && <polyline fill="none" stroke="#62fce0" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"
      points={match.map(pair=>pair.join(',')).join(' ')}/>}
    {(complete || favorite) && coords.map(([x,y],i)=> (complete || favorite === rows[i].id) &&
      <g key={i} className="sky-burst" transform={`translate(${x} ${y})`}>
        {[0,1,2,3,4,5,6,7].map(n=><g key={n} transform={`rotate(${n*45})`}>
          <path d={shine} fill={n%2 ? '#f69977' : '#ffeeb0'} />
        </g>)}
      </g>)}
  </svg>;
}

export default function DaySky({ rows, page, changePage, activeId, open, seen, favorite, complete, related, children }) {
  const first = page * batchSize;
  const batch = rows.slice(first, first + batchSize);
  const coords = paths[batch.length];
  const pages = Math.ceil(rows.length / batchSize);
  return <section className="day-sky" aria-label="Созвездие дня">
    <div className="day-sky-board" key={page} data-count={batch.length} data-complete={complete}>
      <Night coords={coords} rows={batch} seen={seen} favorite={favorite} complete={complete} related={related}/>
      {batch.map(({id, topics}, i) => {
        const number = first + i + 1;
        const main = favorite === id;
        const label = topics[0];
        return <button type="button" className="day-star" key={id} style={{left:coords[i][0]/3.6+'%',top:coords[i][1]/1.8+'%'}}
          data-match={related ? related.entryIds.includes(id) : undefined}
          aria-pressed={id === activeId} onClick={() => open(id)}
          aria-label={['Запись '+number,label,main ? 'Главный момент' : seen.has(id) ? 'Звезда зажжена' : 'Зажечь звезду'].filter(Boolean).join(' · ')}>
          <StarToken number={number} lit={seen.has(id)} main={main}/>
          {related?.entryIds.includes(id) ? <small>{related.label}</small> : label && <small>{label}</small>}
        </button>;
      })}
      {!batch.length && children}
    </div>
    {pages>1 && <div className="day-sky-pages">
      <button type="button" disabled={!page} aria-label="Предыдущие звёзды" onClick={()=>changePage(page-1)}><ChevronLeft/></button>
      <span>{batch.length===1 ? first+1 : (first+1)+'–'+(first+batch.length)} из {rows.length}</span>
      <button type="button" disabled={page+1>=pages} aria-label="Следующие звёзды" onClick={()=>changePage(page+1)}><ChevronRight/></button>
    </div>}
  </section>;
}
