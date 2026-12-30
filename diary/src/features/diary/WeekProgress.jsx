import { useState } from 'react';
import { ChevronRight, Sparkles } from '../../components/ClayIcon';
import Page from '../../components/Page';
import Modal from '../../components/Modal';
import { useAppNav } from '../../navigation/appNav';
import WeekDetails from './WeekDetails';
import EmberLinks from './EmberLinks';
import useEmberLinks from './useEmberLinks';
import { plural } from './utils';
import { weekProgress } from './reportWeek';
import { standSteps } from './standAttempts';
import useJourney from '../path/useJourney';
import { morningReturn, recentDays } from '../path/observations';
import { lazyScreen } from '../../components/lazyScreen';
import { CardIcon, Meter } from './WeekMeter';
import star from '../../assets/ember/star.webp';
import diarySmile from '../../assets/intro/diary-joy.webp';
import yarnArt from '../../assets/yarn/play.webp';
import nightArt from '../../assets/night/moon.webp';
import moon from '../../assets/intro/diary-night.webp';
import book from '../../assets/tests/diary-answers.webp';
import './week-progress.css';

const DayMap = lazyScreen(() => import('./DayMap'));

function JournalActions({ onPick, onPath, onPause }) {
  const [more, setMore] = useState(false);
  const items = [
    [book, 'Подобрать тест', 'О чём думаешь?', onPick],
    [diarySmile, 'Как это работает', 'О разгрузке и маленьких шагах', () => onPath('method')],
    onPause ? [star, 'Без подсказок', 'Перейти к обычной записи', onPause]
      : [star, 'Мой путь', 'Вернуться к подсказкам', () => onPath('journey')],
  ];
  return <>
    <div className="journal-actions journal-games" role="group" aria-label="Игры для записи в дневник">
      <button type="button" onClick={()=>onPath('yarn')} aria-haspopup="dialog">
        <img src={yarnArt} alt="" width="44" height="44"/>Выговориться</button>
      <button type="button" onClick={()=>onPath('night')} aria-haspopup="dialog">
        <img src={nightArt} alt="" width="42" height="42"/>Перед сном</button>
      <button type="button" aria-label="Ещё" aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}>•••</button>
    </div>
    {more && <Modal title="Ещё в дневнике" onClose={() => setMore(false)}>
      <div className="journal-more">
        {items.map(([art, title, caption, choose]) => <button type="button" key={title} className="ui-row"
          onClick={() => { setMore(false); choose(); }}>
          <img src={art} alt="" width="44" height="44" />
          <span>{title}<small>{caption}</small></span><ChevronRight size={18} />
        </button>)}
      </div>
    </Modal>}
  </>;
}

const titles = { week: 'Моя неделя', cards: 'Карта дня', links: 'Связи недели' };

export default function JournalDay({ active, placeholder, diary, today, onEntry, onCheck, onPick, request, children, guided, onPause }) {
  const { navigate, openPath } = useAppNav();
  const [page, setPage] = useState(null);
  const [handled, setHandled] = useState(null);
  const openingWeek = request?.weekPage && request.id !== handled && Object.hasOwn(titles, request.weekPage);
  if (openingWeek) {
    setHandled(request.id);
    setPage({ name: request.weekPage, section: request.weekSection });
  }
  const { log, task, quest } = useJourney();
  const morning = morningReturn(log, today, task, diary.entries, new Date().getHours());
  const days = recentDays(log, today);
  const steps = standSteps(days);
  const data = { ...weekProgress(diary.entries, today), steps };
  const links = useEmberLinks(data.week, today);
  const inDiary = task?.entryId && (diary.pendingStep?.id === task.entryId
    || diary.entries.some(e => e.id === task.entryId && e.journey?.outcome));
  const currentTask = !inDiary && task && !task.outcome && days.some(d => d.day === task.day) ? task : null;
  const hasStep = diary.pendingStep || currentTask;
  const close = () => setPage(null);
  const go = target => { close(); navigate(target); };
  const path = target => {
    close();
    if (target === 'steps' && currentTask?.entryId && quest?.entryId === currentTask.entryId) {
      return openPath('journey');
    }
    openPath(target);
  };
  const check = () => { close(); onCheck(); };
  const open = (name, options) => setPage(page?.from?.name === name ? page.from : { name, ...options, from: page });
  const selectSection = section => setPage({ ...page, section });
  const back = () => setPage(page.from ?? null);
  const cardsOpen = page?.name === 'cards';
  const screen = cardsOpen ? page.from : page;
  const follow = entry => { close(); onEntry(entry); };
  return <>
    {placeholder || <>
      <section className="week-panel clay-raised-sm" aria-label="Прогресс за неделю">
        <button type="button" className="week-summary" onClick={() => open('week')}>
          <Meter data={data} />
        </button>
        <div className="week-footer">
          <button type="button" className="week-card-button" aria-haspopup="dialog" onClick={() => open('cards')}>
            <CardIcon />Карта дня
          </button>
          {links.cards.length > 0 && <button type="button" className="week-pending" onClick={() => open('links')}
            title="Огонёк заметил связь">
            <Sparkles size={20} />{links.cards.length} {plural(links.cards.length, ['связь', 'связи', 'связей'])}
          </button>}
          {hasStep && <button type="button" onClick={diary.pendingStep ? check : () => path('steps')} title="Как прошёл шаг?">
            <img src={star} alt="" width="20" height="20" />Мой шаг
          </button>}
        </div>
      </section>
      {morning && !(guided && quest?.stage === 'insight' && quest.resting) && <button type="button" className="stand-morning ui-row" onClick={() => path('morning')}>
        <img src={moon} alt="" width="50" height="50" />
        <span><b>Как спалось?</b><small>{morning}</small></span><ChevronRight size={20} />
      </button>}
      {children}
      <JournalActions onPick={onPick} onPath={path} onPause={onPause} />
    </>}
    {!placeholder && screen && <Page key={screen.name} title={titles[screen.name]} onBack={back}>
      <div className="week-page">
        {screen.name === 'week' && <WeekDetails data={data} today={today} pending={diary.pendingStep} task={currentTask} log={log}
          section={screen.section} onSection={selectSection} open={open} onPath={path} onGo={go} onEntry={follow}
          onCheck={check} links={links} />}
        {screen.name === 'links' && <EmberLinks week={data.week} today={today} onGo={go} open={open} links={links} />}
      </div>
    </Page>}
    {active && cardsOpen && !placeholder && <DayMap key={today} day={today}
      entries={diary.entries} onClose={back} onEntry={follow}
      onWrite={() => go({ tab:'diary', date:today, compose:true, freshDraft:true })} onPrompt={go} />}
  </>;
}
