import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ArrowLeft, CalendarDays, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useTheme } from '../../context/theme';

export function TabTitle({ title, hidden = false }) {
  const { winter } = useTheme();
  if (winter) return <WinterHeader title={title} />;
  return <h1 className={hidden ? 'sr-only' : 'screen-title'}><ClayText text={title} /></h1>;
}

export function WinterHeader({ today, onClick, title, children }) {
  const { logo } = useTheme();
  return (
    <header className={title ? 'winter-header winter-header--tab' : 'winter-header'}>
      <div className="winter-brand">
        <img src={logo} alt="" width="34" height="34" draggable="false" />
        <ClayText text="Азбука Я" />
      </div>
      {children ?? (
        <h1 className={title || today ? 'winter-title' : 'winter-title winter-title--month'}>
          <ClayText text={title ?? (today ? 'Сегодня' : 'Календарь')} />
        </h1>
      )}
      {onClick && <button type="button" className="winter-date" onClick={onClick} aria-label={today ? 'Открыть календарь' : undefined}>
        {today ? (
          <><CalendarDays size={20} />{format(parseISO(today), 'd MMMM', { locale: ru })}<ChevronRight size={14} /></>
        ) : (
          <><ArrowLeft size={19} />К дневнику</>
        )}
      </button>}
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
