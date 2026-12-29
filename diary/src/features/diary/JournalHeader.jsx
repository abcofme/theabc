import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, ChevronDown, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ProgressBanner from '../../components/ProgressBanner';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import cover from '../../assets/yarn/play.webp';
import star from '../../assets/ember/star.webp';
import WeekStrip from './WeekStrip';
import './journal.css';

export default function JournalHeader({ today, winter, onCalendar, daysWithEntries, onSelect }) {
  const { openPath } = useAppNav();
  const date = <time dateTime={today}>{format(parseISO(today), 'd MMMM', { locale: ru })}</time>;
  const brand = winter && <WinterBrand />;

  return <header className="journal-header">
    {import.meta.env.BASE_URL === '/test/' ? (
      <div className="progress-header diary-header">
        <div>
          {brand}
          <h1 className="screen-title"><ClayText text="Сегодня" /></h1>
          <button type="button" className="winter-date mt-2" onClick={onCalendar} aria-label="Открыть календарь">
            <CalendarDays size={20} />{date}<ChevronRight size={14} />
          </button>
        </div>
        <ProgressBanner title="Выговориться" onClick={() => openPath('yarn')}>
          <img className="progress-banner__art" src={cover} alt="" draggable="false" />
          <img className="journal-star" src={star} alt="" draggable="false" />
          <img className="journal-star" src={star} alt="" draggable="false" />
          <img className="journal-star" src={star} alt="" draggable="false" />
        </ProgressBanner>
      </div>
    ) : (
      <>
        {brand}
        <h1>
          <button type="button" className="journal-date" onClick={onCalendar} aria-label="Открыть календарь">
            <ClayText text="Сегодня" />
            <span>{date}<ChevronDown size={14} /></span>
          </button>
        </h1>
      </>
    )}
    <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={onSelect} />
  </header>;
}
