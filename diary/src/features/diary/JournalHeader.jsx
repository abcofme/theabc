import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import cover from '../../assets/yarn/cover.webp';
import movingCover from '../../assets/yarn/cover-motion.webp';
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
    {import.meta.env.BASE_URL === '/test/' && <button type="button" className="journal-game" onClick={() => openPath('yarn')}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={cover} />
        <img src={movingCover} alt="" width="500" height="200" draggable="false" />
      </picture>
      <span>Выговориться <ChevronRight size={17} /></span>
    </button>}
  </header>;
}
