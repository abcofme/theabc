import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ArrowLeft, CalendarDays, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import logo from '../../assets/logo.webp';

export function WinterHeader({ today, onClick }) {
  return (
    <header className="winter-header">
      <div className="winter-brand">
        <img src={logo} alt="" width="34" height="34" />
        <ClayText text="Азбука Я" />
      </div>
      <h1 className={today ? 'winter-title' : 'winter-title winter-title--month'}>
        <ClayText text={today ? 'Сегодня' : 'Календарь'} />
      </h1>
      <button type="button" className="winter-date" onClick={onClick} aria-label={today ? 'Открыть календарь' : undefined}>
        {today ? (
          <><CalendarDays size={20} />{format(parseISO(today), 'd MMMM', { locale: ru })}<ChevronRight size={14} /></>
        ) : (
          <><ArrowLeft size={19} />К дневнику</>
        )}
      </button>
    </header>
  );
}

export function WinterQuestion({ question }) {
  return (
    <aside className="winter-question">
      <div>
        <ClayText as="h2" text="Вопрос дня" />
        <p>{question}</p>
      </div>
    </aside>
  );
}
