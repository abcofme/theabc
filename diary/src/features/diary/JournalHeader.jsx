import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import cover from '../../assets/yarn/play-square.webp';
import WeekStrip from './WeekStrip';
import './journal.css';

export default function JournalHeader({ today, winter, onCalendar, daysWithEntries, onSelect }) {
  const { openPath } = useAppNav();

  const date = parseISO(today);
  return <header className="journal-header">
    <div className="journal-dates">
      {winter && <WinterBrand />}
      <h1>
        <button type="button" className="journal-date" onClick={onCalendar} aria-label="Открыть календарь">
          <ClayText text="Сегодня" />
          <span>
            <time dateTime={today}>{format(date, 'd MMMM', { locale: ru })}</time>
            <time dateTime={today}>{format(date, 'd MMM', { locale: ru })}</time>
            <ChevronDown size={14} />
          </span>
        </button>
      </h1>
      <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={onSelect} />
    </div>
    {import.meta.env.BASE_URL === '/test/' && <button type="button" className="journal-game" onClick={() => openPath('yarn')}>
      <img src={cover} alt="" width="640" height="640" draggable="false" />
      <svg viewBox="0 0 640 640" className="journal-sparkles" aria-hidden="true">
        {[[461, 91, 24], [109, 323, 17], [530, 378, 17]].map(([x, y, radius]) =>
          <g key={x} transform={`translate(${x} ${y}) scale(${radius})`}>
            <path d="M0 -1.5Q.14 -.13 1.38 0Q.14 .13 0 1.5Q-.14 .13 -1.38 0Q-.14 -.13 0 -1.5" />
          </g>)}
      </svg>
      <span>Выговориться</span>
    </button>}
  </header>;
}
