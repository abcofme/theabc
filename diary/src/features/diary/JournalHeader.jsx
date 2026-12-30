import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ProgressBanner from '../../components/ProgressBanner';
import { useAppNav } from '../../navigation/appNav';
import { WinterBrand } from '../winter/WinterDecor';
import journal from '../../assets/intro/diary-welcome.webp';
import cover from '../../assets/yarn/play.webp';
import coverMotion from '../../assets/yarn/play-motion.webp';
import WeekStrip from './WeekStrip';
import './journal.css';

function YarnCover({ active }) {
  const [ready, setReady] = useState(false);
  return <span className="journal-game-art">
    {(!active || !ready) && <img src={cover} alt="" draggable="false" />}
    {active && <picture hidden={!ready}>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={coverMotion} />
      <img src={cover} alt="" draggable="false" onLoad={() => setReady(true)} onError={() => setReady(false)} />
    </picture>}
  </span>;
}

export default function JournalHeader({ today, winter, onCalendar, daysWithEntries, onSelect, active }) {
  const { openPath } = useAppNav();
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
      {import.meta.env.BASE_URL === '/test/' ? (!winter &&
        <img src={journal} className="journal-host" alt="" width="104" height="119" draggable="false" />)
        : <ProgressBanner title="Выговориться" onClick={() => openPath('yarn')}>
        <YarnCover active={active} />
      </ProgressBanner>}
    </div>
    <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={onSelect} />
  </header>;
}
