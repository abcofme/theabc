import { useId } from 'react';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { ChevronRight } from '../../components/ClayIcon';
import { plural } from './utils';
import oak from '../../assets/leaves/oak.webp';
import maple from '../../assets/leaves/maple.webp';
import grape from '../../assets/leaves/grape.webp';

const leaves = [oak, maple, grape, oak, maple];

export function Branch({ branch, onNavigate }) {
  const { navigate } = useAppNav();
  const bark = useId();
  const petal = useId();
  if (!branch) return null;
  const count = branch.leaves.length;
  const caption = count === 5 ? 'Ветка собрана!' : 'Моя ветка';
  return (
    <section className="journey-branch" aria-label="Записи и шаги">
      <div className="flex items-center justify-between gap-2">
        <ClayText text={caption} /><span>{count} из 5</span>
      </div>
      <svg viewBox="0 0 320 88" aria-hidden="true">
        <defs>
          <linearGradient id={bark} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#c97b47" /><stop offset=".45" stopColor="#ae6032" /><stop offset="1" stopColor="#783522" />
          </linearGradient>
          <radialGradient id={petal} cx=".38" cy=".28" r=".7">
            <stop stopColor="#ffba99" /><stop offset=".5" stopColor="#fa825e" /><stop offset="1" stopColor="#c6413d" />
          </radialGradient>
        </defs>
        <path d="M8 67 Q54 55 95 69 T194 68 T311 63" fill="none" stroke={`url(#${bark})`} strokeWidth="9" strokeLinecap="round" />
        <path d="M8 65 Q54 53 95 67 T194 66 T311 61" fill="none" stroke="#ffc887" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
        {leaves.map((leaf, i) => {
          const item = branch.leaves[i];
          return <g key={item?.id ?? -i} transform={`translate(${37 + i * 61} ${[62, 70, 73, 62, 60][i]})`}>
            <path d="M0 0 Q-5 -7 0 -12" fill="none" stroke="#94623e" strokeWidth="4" strokeLinecap="round" />
            <g transform={`translate(0 -10) rotate(${i % 2 ? 18 : -16})`}>
              {item ? <image href={leaf} x="-23" y="-43" width="46" height="46" className="journey-grow" /> :
                <path d="M0 0 Q-24 -6 -11 -28 Q10 -23 0 0Z" fill="currentColor" opacity=".19" />}
            </g>
            {item?.flower && <g transform="translate(15 -7)"><g className="journey-grow">
              {[0, 72, 144, 216, 288].map(d => <ellipse key={d} cy="-6" rx="4.3" ry="6" fill={`url(#${petal})`}
                stroke="#bc4933" strokeWidth=".75" transform={`rotate(${d})`} />)}
              <circle r="4.3" fill="#ffdb6b" stroke="#cf8733" />
            </g></g>}
          </g>;
        })}
      </svg>
      <p className="ui-secondary">За запись растёт лист, за отметку о шаге — цветок. Можно пропускать дни.</p>
      <button type="button" className="journey-link" onClick={() => {
        onNavigate?.();
        navigate({ tab: 'profile', section: 'reports' });
      }}>
        Отчёты · {branch.total} {plural(branch.total, ['запись', 'записи', 'записей'])} · {branch.flowers} {plural(branch.flowers, ['цветок', 'цветка', 'цветов'])}
        <ChevronRight size={16} />
      </button>
    </section>
  );
}
