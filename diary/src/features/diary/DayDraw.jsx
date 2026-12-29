import { useRef } from 'react';
import { ArrowLeft, PenLine, RefreshCw, X } from 'lucide-react';
import { useTheme } from '../../context/theme';
import { formatDay } from '../reports/reportTypes';
import DiaryMascot from '../profile/DiaryMascot';
import { CardSources } from './EmberLinks';
import { standPraise } from './weekCards';

function Star({ x, y, size = 1 }) {
  return <path fill="currentColor" transform={`translate(${x} ${y}) scale(${size})`}
    d="M0 -10 Q1 -1.5 8 0 Q1 1.5 0 10 Q-1 1.5 -8 0 Q-1 -1.5 0 -10Z" />;
}

function Tree({ x, y, size, snowy }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-3 -26H3V5H-3Z" fill="#604229" />
    {[-6,-24,-42].map((dy, i) => <g key={dy} transform={`translate(0 ${dy}) scale(${1-i*.17})`}>
      <path d="M-22 0 Q-9 -16 -3 -40 Q0 -47 3 -40 Q9 -18 22 0 Q25 8 0 8 T-22 0" fill="var(--pine)" />
      <path d="M-16 -9 Q-7 -26 -3 -40 Q0 -47 3 -40 Q9 -22 16 -9 Q18 -4 5 -9 Q2 0 -6 -8 Q-19 -3 -16 -9" fill={snowy ? '#fff8e4' : '#57af81'} />
    </g>)}
  </g>;
}

// Каждый вопрос получает постоянную иллюстрацию, в том числе при ходе назад.
function Landscape({ snowy, night }) {
  return <svg viewBox="0 0 320 188" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    {night ? <path d="M66 31 A23 23 0 1 0 93 58 A23 23 0 0 1 66 31" fill="#ffe38d" />
      : <g fill="#ffda74"><circle cx="244" cy="50" r="32" opacity=".34"/><circle cx="244" cy="50" r="24"/></g>}
    <g color="#fff4cc">
      {[[31,23,.6],[118,26,.76],[206,17,.47],[284,22,.55],[96,74,.47],[270,87,.8],[50,99,.85],[219,70,.69]]
        .map(([x,y,size]) => <Star key={x} x={x} y={y} size={size} />)}
      {sparks.map(([x,y],i) => <circle key={x} cx={x} cy={y} r={i%3 ? 1.3 : 2.2} fill="currentColor" />)}
    </g>
    <path d="M-8 128L64 58Q69 53 73 58L161 135 225 82 247 104 300 57 339 103V183H-8Z" fill="var(--peak)"/>
    <path d="M34 87L65 57Q69 53 73 58L102 83 77 73 68 78 59 72Z M275 79L300 57 323 83 300 73 291 78 287 73Z" fill="#fff3d4"/>
    <path d="M0 87Q42 91 89 122Q148 166 232 107Q291 74 320 108V188H0Z" fill="var(--valley)"/>
    <path d="M0 135Q50 102 131 149Q222 128 320 115V188H0Z" fill="var(--bank)" />
    <Tree x={49} y={135} size={.74} snowy={snowy}/><Tree x={20} y={153} size={1.3} snowy={snowy}/>
    <Tree x={293} y={147} size={1.14} snowy={snowy}/><Tree x={268} y={147} size={.59} snowy={snowy}/>
    <path d="M0 141Q48 133 92 145Q135 128 225 143Q312 128 320 147V188H0Z" fill="var(--snow)"/>
    <ellipse cx="160" cy="154" rx="70" ry="7" fill="var(--peak)" opacity=".37"/>
    <path d="M0 168Q76 154 126 170T320 162V189H0Z" fill="var(--paper)"/>
    <g color="#ffca55"><Star x={70} y={139}/><Star x={243} y={132} size={.9}/></g>
  </svg>;
}

const sparks = [[13,59],[35,43],[85,18],[160,14],[237,22],[188,30],[99,53],[281,61],[308,28],[253,92],[211,48],[117,91],[143,44],[31,81],[61,18],[303,78]];

export default function DayDraw({ card, week, stars, today, visible, draw, previous, answer, close }) {
  const { winter } = useTheme();
  const touch = useRef(null);
  const title = standPraise(card, week.length, stars) || card.title;
  const night = !!card.focus || card.ai || card.id.endsWith('-1') || card.id.startsWith('pair-');
  const scene = night ? 'night' : card.attempt || card.id.endsWith('-2') ? 'sunset' : 'day';
  const date = (card.dates || [today]).map(formatDay).join(' · ');
  function swipe(e) {
    const start = touch.current;
    touch.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) < 52 || Math.abs(dx) < 1.7 * Math.abs(dy)) return;
    if (dx < 0) draw();
    else previous?.();
  }
  return <div className="daily-draw">
    <header>
      <h2 tabIndex={-1}>Карта дня</h2>
      <button type="button" aria-label="Закрыть" onClick={close}><X size={24} /></button>
    </header>
    <div className="draw-pile" aria-live="polite">
      <article key={card.id} className="draw-face" data-scene={scene} data-snow={!!winter}
        onTouchStart={e => { touch.current = e.touches.length === 1 && !e.target.closest('details') ? e.touches[0] : null; }}
        onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
        <div className="draw-window">
          <Landscape snowy={winter} night={night}/>
          <DiaryMascot initial={card.attempt || card.id === 'day' ? 'curious' : 'joy'} active={visible} />
          <span className="draw-date">{date}</span>
        </div>
        <div className="day-card-content draw-question">
          <div>
            {card.ai && <small>Предположение ИИ</small>}
            {title !== 'Карта дня' && <h3>{title}</h3>}
            <strong>{card.question}</strong>
            {card.context && <p>{card.context}</p>}
            {card.attempt && <b>{card.attempt.outcome}</b>}
            <CardSources card={card} week={week}/>
          </div>
        </div>
        <svg className="draw-gilt" viewBox="0 0 160 24" aria-hidden="true">
          <path d="M3 12H56 M104 12H157" stroke="currentColor" strokeWidth="1.6" />
          <Star x={63} y={12} size={.55}/><Star x={80} y={12}/><Star x={97} y={12} size={.55}/>
        </svg>
      </article>
    </div>
    <footer>
      <button type="button" className="ui-button ui-button--primary" onClick={answer}>
        <PenLine size={19} />Ответить в дневнике
      </button>
      <div>
        {previous && <button type="button" aria-label="Предыдущая карта" onClick={previous}><ArrowLeft size={21}/></button>}
        <button type="button" onClick={draw}><RefreshCw size={18}/>Другая карта</button>
      </div>
    </footer>
  </div>;
}
