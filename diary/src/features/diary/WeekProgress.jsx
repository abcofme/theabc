import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, RefreshCw, PenLine, Sparkles, X } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import Modal from '../../components/Modal';
import { useAppNav } from '../../navigation/appNav';
import { useBackHandler } from '../../navigation/backStack';
import { useProfile } from '../../context/profile';
import DiaryMascot from '../profile/DiaryMascot';
import { formatDay, REPORT_TYPES } from '../reports/reportTypes';
import WeekDetails from './WeekDetails';
import { WeekExamples } from './WeekReports';
import EmberLinks, { CardSources } from './EmberLinks';
import useEmberLinks from './useEmberLinks';
import { currentUser } from '../../utils/platform';
import { dayKey, plural } from './utils';
import { dailyCardDue, markDailyCardShown } from './dailyCardVisit';
import { weekProgress } from './reportWeek';
import { standAttempts, standSteps } from './standAttempts';
import useJourney from '../path/useJourney';
import { morningReturn, recentDays } from '../path/observations';
import { drawCard, standDeck, standFirst, standPraise, weekCards } from './weekCards';
import { CardIcon, Meter } from './WeekMeter';
import star from '../../assets/ember/star.webp';
import diarySmile from '../../assets/intro/diary-joy.webp';
import moon from '../../assets/intro/diary-night.webp';
import book from '../../assets/tests/diary-answers.webp';
import './week-progress.css';

const stand = import.meta.env.BASE_URL === '/test/';

function listenVisibility(sync) {
  document.addEventListener('visibilitychange', sync);
  return () => document.removeEventListener('visibilitychange', sync);
}
const isVisible = () => !document.hidden;

// В альбомной ориентации дневник занимает место значка в шапке, не сдвигая вопрос.
const shortScreen = window.matchMedia('(max-height: 460px)');
const readCompact = () => shortScreen.matches;
function listenCompact(sync) {
  shortScreen.addEventListener('change', sync);
  return () => shortScreen.removeEventListener('change', sync);
}

function DailyCards({ visible, week, today, onGo, onClose, initialCard, links, stars }) {
  const { profile } = useProfile();
  const compact = useSyncExternalStore(listenCompact, readCompact);
  const owner = currentUser()?.id;
  const dialog = useRef(null);
  useBackHandler(true, onClose, { keepLayout: true });
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.querySelector('h2').focus({ preventScroll: true });
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    if (visible && dialog.current?.open) markDailyCardShown(owner, today);
  }, [owner, today, visible]);
  const deck = [...(stand ? standDeck : weekCards)(week, profile, today), ...links.cards];
  // Пока человек не листал колоду, можно дождаться данных из дневника.
  const [history, setHistory] = useState(() => initialCard ? [initialCard] : stand ? [] : ['day']);
  const card = deck.find(c => c.id === history.at(-1)) ?? (stand ? standFirst(deck, today) : deck[0]);
  const praise = stand && standPraise(card, week.length, stars);
  const mascot = <DiaryMascot key={card.id} initial={card.id === 'day' || card.attempt ? 'curious' : 'joy'} active={visible} />;
  function draw() {
    setHistory(drawCard(deck, history.length ? history : [card.id], card));
    window.Telegram.WebApp.HapticFeedback?.selectionChanged();
  }
  return createPortal(
    <dialog ref={dialog} className="day-dialog" aria-label="Карта дня"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={stand ? 'day-card stand-day-card' : 'day-card'}>
        <header>
          {compact ? mascot : <CardIcon />}
          <ClayText as="h2" tabIndex={-1} text="Карта дня" />
          <button type="button" className="ui-icon-button" aria-label="Закрыть" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="day-card-content" key={card.id} aria-live="polite">
          <section>
            <p className="ui-secondary">{card.ai && 'Предположение ИИ · '}{(card.dates || [today]).map(formatDay).join(' · ')}</p>
            {stand && card.attempt ? <div className="stand-card-attempt">
              {!compact && mascot}
              <div>
                <h3>Твой шаг</h3>
                <p>{card.context}</p>
                <b>{card.attempt.outcome}</b>
              </div>
            </div> : <>
              {!compact && mascot}
              {praise ? <h3 className="stand-card-win">{stars ? <img src={star} alt="" width="24" height="24" /> : <Sparkles size={20} />}{praise}</h3>
                : card.id !== 'day' && <ClayText as="h3" text={card.title} />}
              <p className="ui-secondary">{card.context}</p>
            </>}
            {!stand && <CardSources card={card} week={week} />}
            <strong>{card.question}</strong>
            {stand && <CardSources card={card} week={week} />}
          </section>
        </div>
        <footer>
          <button type="button" className="ui-button ui-button--primary" onClick={() => onGo({
            tab: 'diary', date: today, card: card.id, question: card.question, focus: card.focus, compose: true,
          })}><PenLine size={17} /> Ответить в дневнике</button>
          <div className="day-card-browse">
            {history.length > 1 && <button type="button" aria-label="Предыдущая карта" className="ui-icon-button"
              onClick={() => setHistory(history.slice(0, -1))}><ArrowLeft size={18} /></button>}
            <button type="button" className="ui-button ui-button--quiet" onClick={draw}><RefreshCw size={17} /> Другая карта</button>
          </div>
        </footer>
      </div>
    </dialog>, document.body,
  );
}

function JournalActions({ onPick, onPath, onEvening, onPause }) {
  const [more, setMore] = useState(false);
  const items = [
    [book, 'Подобрать тест', 'О чём думаешь?', onPick],
    [diarySmile, 'Как это работает', 'О разгрузке и маленьких шагах', () => onPath('method')],
    onPause ? [star, 'Без подсказок', 'Перейти к обычной записи', onPause]
      : [star, 'Мой путь', 'Вернуться к подсказкам', () => onPath('journey')],
  ];
  return <>
    <div className="journal-actions" role="group" aria-label="Действия дневника">
      <button type="button" onClick={onEvening ?? (() => onPath('night'))}><img src={moon} alt="" width="30" height="30" />Перед сном</button>
      <button type="button" aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}>Ещё</button>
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

const titles = { week: 'Моя неделя', cards: 'Карты дневника', links: 'Связи недели', ...(!stand && { sample: 'Примеры отчётов' }) };

export default function JournalDay({ active, covered, placeholder, diary, today, onEntry, onCheck, onPick, request, children, guided, onEvening, onPause }) {
  const { navigate, openPath } = useAppNav();
  const [page, setPage] = useState(null);
  const [handled, setHandled] = useState(null);
  const openingWeek = request?.weekPage && request.id !== handled && Object.hasOwn(titles, request.weekPage);
  if (openingWeek) {
    setHandled(request.id);
    setPage({ name: request.weekPage, section: request.weekSection });
  }
  const { log, task, quest } = useJourney();
  const morning = stand && morningReturn(log, today, task, diary.entries, new Date().getHours());
  // Вкладка остаётся смонтированной. Смена даты во время записи сама по себе
  // не должна прерывать диалог, проверяем карту только на входе и при возврате.
  const visible = useSyncExternalStore(listenVisibility, isVisible);
  const visiting = active && visible;
  const [wasVisiting, setWasVisiting] = useState(false);
  if (visiting !== wasVisiting) {
    setWasVisiting(visiting);
    const direct = morning || guided || openingWeek || request?.checkStep || request?.question || request?.focus || request?.freshDraft || (stand && request?.compose);
    if (visiting && !covered && !page && !direct && dailyCardDue(currentUser()?.id, dayKey(new Date()))) {
      setPage({ name: 'cards' });
    }
  }

  const days = recentDays(log, today);
  const steps = stand ? standSteps(days)
    : days.filter(day => day.action && day.outcome).reverse();
  const data = { ...weekProgress(diary.entries, today), steps };
  const links = useEmberLinks(data.week, today);
  const inDiary = stand && task?.entryId && (diary.pendingStep?.id === task.entryId
    || diary.entries.some(e => e.id === task.entryId && e.journey?.outcome));
  const currentTask = !inDiary && task && !task.outcome && days.some(d => d.day === task.day) ? task : null;
  const hasStep = diary.pendingStep || currentTask;
  const close = () => setPage(null);
  const go = target => { close(); navigate(target); };
  const path = target => {
    close();
    if (stand && target === 'steps' && currentTask?.entryId && quest?.entryId === currentTask.entryId) {
      return openPath('journey');
    }
    openPath(stand ? target : { name: target, pending: !!diary.pendingStep });
  };
  const check = () => { close(); onCheck(); };
  const open = (name, options) => setPage(page?.from?.name === name ? page.from : { name, ...options, from: page });
  const selectSection = section => setPage({ ...page, section, type: null });
  const selectReport = type => setPage({ ...page, type });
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
      {stand && <JournalActions onPick={onPick} onPath={path} onEvening={onEvening} onPause={onPause} />}
    </>}
    {!placeholder && screen && <Page key={screen.name} title={titles[screen.name]} onBack={back}>
      <div className="week-page">
        {screen.name === 'week' && <WeekDetails data={data} today={today} pending={diary.pendingStep} task={currentTask} log={log}
          section={screen.section} onSection={selectSection} open={open} onPath={path} onGo={go} onEntry={follow}
          onCheck={check} type={screen.type} onSelect={selectReport} links={links} />}
        {screen.name === 'links' && <EmberLinks week={data.week} today={today} onGo={go} open={open} links={links} />}
        {!stand && screen.name === 'sample' && <WeekExamples type={screen.type ?? REPORT_TYPES[0]} onSelect={selectReport} open={open} />}
      </div>
    </Page>}
    {active && cardsOpen && <DailyCards visible={visible} week={data.week} today={today} onGo={go} onClose={back}
      initialCard={page.cardId} links={links} stars={stand && standAttempts(data).count} />}
  </>;
}
