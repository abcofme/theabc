import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { WinterBrand } from '../winter/WinterDecor';
import journal from '../../assets/intro/diary-welcome.webp';
import WeekStrip from './WeekStrip';
import './journal.css';

export default function JournalHeader({ today, winter, onCalendar, daysWithEntries, onSelect }) {
  const date = <time dateTime={today}>{format(parseISO(today), 'd MMMM', { locale: ru })}</time>;

  return <header className="journal-header">
    <div className="progress-header diary-header">
      <div>
        {winter && <WinterBrand />}
        <h1 className="screen-title"><ClayText text="Сегодня" /></h1>
        <button type="button" className="winter-date mt-2" onClick={onCalendar} aria-label="Открыть календарь">
          <CalendarDays size={20} />{date}<ChevronRight size={14} />
        </button>
      </div>
      {!winter && <img src={journal} className="journal-host" alt="" width="104" height="119" draggable="false" />}
    </div>
    <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={onSelect} />
  </header>;
}
