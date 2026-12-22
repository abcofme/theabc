import { useId } from 'react';
import './reply-pause.css';

// Несколько записей могут ждать ответа одновременно. У каждого пейзажа свои градиенты.
export default function ReplyPause() {
  const id = useId();
  const paint = name => `url(#${id}-${name})`;
  return (
    <div className="reply-pause" role="status">
      <svg viewBox="0 0 420 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={id + '-sky'} x2="0" y2="1">
            <stop stopColor="var(--sky)" />
            <stop offset=".65" stopColor="var(--haze)" />
            <stop offset="1" stopColor="var(--horizon)" />
          </linearGradient>
          <linearGradient id={id + '-lake'} x2="0" y2="1">
            <stop stopColor="var(--horizon)" />
            <stop offset=".42" stopColor="var(--ripple)" />
            <stop offset="1" stopColor="var(--lake)" />
          </linearGradient>
          <radialGradient id={id + '-light'}>
            <stop stopColor="var(--light)" stopOpacity=".95" />
            <stop offset=".42" stopColor="var(--glow)" stopOpacity=".58" />
            <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
          </radialGradient>
          <path id={id + '-pine'} d="M0 0l-2.7 8 1.4-.7-3 6.7 2-.7-3.7 7 5 .4V23h2v-2.3l5-.4-3.7-7 2 .7-3-6.7L2.7 8Z" />
        </defs>

        <path fill={paint('sky')} d="M0 0H420V86H0Z" />
        <g fill="var(--light)" className="pause-stars">
          {[[74, 26], [116, 10], [151, 34], [249, 15], [316, 29], [358, 17], [276, 42]].map(([x, y]) =>
            <circle key={x} cx={x} cy={y} r="1" />)}
        </g>
        <ellipse className="pause-glow" cx="210" cy="64" rx="136" ry="78" fill={paint('light')} />
        <g className="pause-clouds" fill="var(--light)" opacity=".34">
          <path d="M30 33q23-2 37-6t32 1q8 2 37 4Z M242 47q24-2 31-4t28 0q28 3 57 3Z" />
          <path d="M98 49q35-5 53-2l28 2Z M269 24q39-6 68-1Z" opacity=".6" />
        </g>
        <circle cx="210" cy="58" r="17" fill="var(--light)" />
        <path fill="var(--ridge)" opacity=".45" d="M0 60L61 41 94 59 129 51 149 59 165 58 200 75 225 78 258 63 288 55 317 38 335 42 367 54 420 39V86H0Z" />
        <path fill="var(--ridge)" d="M0 32Q39 39 61 54T108 64L156 74 190 85H0ZM255 85Q317 63 339 60T387 37L420 35V85Z" />

        <path fill={paint('lake')} d="M0 85H420V140H0Z" />
        <path fill="var(--ridge)" opacity=".32" d="M0 85H190L121 94 146 96 62 105 0 114ZM255 85H420V109L291 93 305 92Z" />
        <ellipse cx="210" cy="102" rx="60" ry="30" fill={paint('light')} opacity=".58" />
        <g stroke="var(--light)" strokeLinecap="round" fill="none">
          <path className="pause-glints" strokeWidth="2" d="M198 88h28m-19 6h25m-45 6h28m-14 8h32m-54 9h34m-13 12h33" />
          <path className="pause-glints pause-glints--far" strokeWidth="1.5" d="M169 93h27m-1 4h15m8 6h29m-65 9h23m20 10h34m-91 8h19M93 109h23m172 4h41" />
        </g>
        <g fill="var(--shore)">
          <path d="M0 55Q30 64 66 78T136 93Q91 96 0 96ZM420 66L369 74Q346 81 336 87L275 97Q328 100 420 100Z" />
          {[[29, 34, 1.6], [48, 47, 1.3], [60, 59, .93], [68, 51, 1.35], [78, 70, .7], [95, 78, .5],
            [326, 77, .6], [338, 64, 1.1], [348, 71, .58], [360, 48, 1.45], [374, 54, 1.1], [394, 27, 2]].map(([x, y, scale]) =>
            <use href={'#' + id + '-pine'} key={x} transform={`translate(${x} ${y}) scale(${scale})`} />)}
        </g>
      </svg>
      <p>Дневник готовит ответ. Можно вернуться позже.</p>
    </div>
  );
}
