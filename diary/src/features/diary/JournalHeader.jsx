import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import frog from '../../assets/pond/frog.webp';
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
    <button type="button" className="journal-pond clay-raised-sm" onClick={() => openPath('pond')}>
      <img src={frog} alt="" width="42" height="42" />
      <span>Выговориться<small>Игра на пруду</small></span>
    </button>
  </header>;
}
