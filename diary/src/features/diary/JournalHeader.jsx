import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import { dailyMark } from '../path/observations';
import useJourney from '../path/useJourney';
import './journal.css';

export default function JournalHeader({ today, winter, onCalendar }) {
  const { openPath } = useAppNav();
  const { log } = useJourney();
  const { hint } = dailyMark(log?.[today]);

  return <header className="journal-header">
    <div>
      {winter && <WinterBrand />}
      <h1>
        <button type="button" className="journal-date" onClick={onCalendar} aria-label="Открыть календарь">
          <ClayText text="Сегодня" />
          <span>{format(parseISO(today), 'd MMMM', { locale: ru })} <ChevronDown size={14} /></span>
        </button>
      </h1>
    </div>
    <button type="button" className="journal-marks clay-raised-sm" onClick={() => openPath('track')}>
      <span className="journal-bars" aria-hidden="true"><i /><i /><i /></span>
      <span>Мои отметки<small>{hint}</small></span>
    </button>
  </header>;
}
