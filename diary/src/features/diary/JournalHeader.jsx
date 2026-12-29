import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import fire from '../../assets/island/fire.webp';
import dancingFire from '../../assets/island/fire-motion.webp';
import './journal.css';

export default function JournalHeader({ today, winter, onCalendar }) {
  const { openPath } = useAppNav();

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
    <button type="button" className="journal-island" onClick={() => openPath('island')}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={fire} />
        <img src={dancingFire} alt="" width="484" height="230" draggable="false" />
      </picture>
      <span>Выговориться <ChevronRight size={17} /></span>
    </button>
  </header>;
}
