import { useEffect } from 'react';
import { CalendarDays, Check, Moon, Sun } from 'lucide-react';
import Page from '../../components/Page';
import { useTheme } from '../../context/theme';
import { appearanceNames } from './appearance';
import { week, winterForDay } from './winter';
import './appearance-picker.css';

const scene = id => new URL(`../../assets/winter/${id}.webp`, import.meta.url).href;

export default function AppearancePicker({ close }) {
  const { appearance, chooseAppearance, today } = useTheme();
  const scheduled = winterForDay(today);
  useEffect(() => {
    const escape = e => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [close]);

  function option(id, content) {
    const selected = id === appearance;
    return <button key={id} type="button" className="theme-choice" data-design={id}
      aria-label={appearanceNames[id]} aria-pressed={selected}
      onClick={() => { chooseAppearance(id); close(); }}>
      {content}
      {selected && <span className="theme-check"><Check size={17} strokeWidth={4} /></span>}
    </button>;
  }

  return <Page title="Оформление" onBack={close}>
    <div className="appearance-picker">
      <section aria-label="Базовые темы">
        <h3>Базовые</h3>
        <div className="theme-grid">
          {option('light', <><Sun size={24} />Светлая</>)}
          {option('dark', <><Moon size={23} />Тёмная</>)}
        </div>
      </section>
      <section aria-label="Новогодние темы">
        <h3>Новый год</h3>
        <div className="theme-grid">
          {option('auto', <><CalendarDays size={26} /><span>По календарю
            {scheduled && <small>Сегодня · {appearanceNames[scheduled.id]}</small>}
          </span></>)}
          {week.map(({ id, theme }) => option(id, <>
            <img src={scene(id)} alt="" draggable="false" />
            <span className="theme-name" data-tone={theme}>{appearanceNames[id]}</span>
          </>))}
        </div>
      </section>
    </div>
  </Page>;
}
