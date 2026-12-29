import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, ChevronRight, RefreshCw, PenLine, Sparkles, X } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import Modal from '../../components/Modal';
import { useAppNav } from '../../navigation/appNav';
import { useBackHandler } from '../../navigation/backStack';
import { useProfile } from '../../context/profile';
import DiaryMascot from '../profile/DiaryMascot';
import { FEW_ENTRIES, formatDay, REPORT_TYPES } from '../reports/reportTypes';
import { WeekReports, WeekExamples } from './WeekReports';
import EmberLinks, { CardSources, EmberButton } from './EmberLinks';
import useEmberLinks from './useEmberLinks';
import { currentUser, isGuest } from '../../utils/platform';
import { dayKey, plural } from './utils';
import { dailyCardDue, markDailyCardShown } from './dailyCardVisit';
import { entriesLabel, weekProgress } from './reportWeek';
import useJourney from '../path/useJourney';
import { recentDays } from '../path/observations';
import { situationLabel, weekCards } from './weekCards';
import spark from '../../assets/ember/spark.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import still from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';
import diaryFace from '../../assets/intro/diary-curious.webp';
import diarySmile from '../../assets/intro/diary-joy.webp';
import moon from '../../assets/intro/diary-night.webp';
import anya from '../../assets/intro/anya-avatar.webp';
import book from '../../assets/tests/diary-answers.webp';
import './week-progress.css';

function Flame({ empty, celebrate }) {
  const [happy, setHappy] = useState(celebrate);
  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2000);
    return () => clearTimeout(timer);
  }, [happy]);
  return <picture className="week-flame">
    <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
    <img alt="" width="90" height="90" draggable="false" src={happy ? joy : empty ? spark : idle} />
  </picture>;
}

function Meter({ data, detail }) {
  const { week, outcomes, remaining, steps } = data;
  const count = week.length;
  const label = detail && count ? situationLabel(week[0]) : '';
  const topic = label && label !== 'Запись' ? label + ' · ещё' : 'Ещё';
  const hint = !count ? 'Добавь первую запись'
    : remaining ? `${topic} ${entriesLabel(remaining)}${detail ? '' : ' для отчётов'}` : `${entriesLabel(count)} за 7 дней`;
  return <span className="week-meter">
    <Flame key={count + '-' + outcomes.length} empty={!count} celebrate={steps.length > 0 || outcomes.length > 0 || (detail && count > 0)} />
    <span className="week-meter__body">
      <span className="week-meter__title">
        <ClayText text={detail ? 'Для всех отчётов' : 'Моя неделя'} />
        {!detail && <ChevronRight size={17} />}
      </span>
      <span className="week-meter__line">
        <span className="week-track" role="progressbar" aria-label="Записи за последние семь дней"
          aria-valuemax={FEW_ENTRIES} aria-valuenow={Math.min(count, FEW_ENTRIES)}
          aria-valuetext={entriesLabel(count)}>
          {Array.from({ length: FEW_ENTRIES }, (_, i) =>
            <span className="clay-pressed" key={i}>
              {i < count && <i />}
              {i < outcomes.length && <img src={star} alt="" />}
            </span>)}
        </span>
        <b>{remaining ? `${count} / ${FEW_ENTRIES}` : <Check size={18} />}</b>
      </span>
      <span className="week-meter__hint">{hint}</span>
      {detail && outcomes.length > 0 && <span className="week-small-steps"><img src={star} alt="" width="22" height="22" />
        {outcomes.length} {plural(outcomes.length, ['звезда', 'звезды', 'звёзд'])} за задания недели</span>}
      {detail && steps.length > 0 && <span className="week-small-steps"><img src={star} alt="" width="22" height="22" />
        Шаги за неделю · {steps.length}</span>}
    </span>
  </span>;
}

function WeekDetails({ data, today, pending, open, onPath, onEntry, onCheck, onGo, type, onSelect, links }) {
  const { profile } = useProfile();
  const { week, outcomes, remaining } = data;
  const last = outcomes[0];
  const repeated = !links.cards.length && weekCards(week, profile, today).find(c => c.id.startsWith('pair-'));
  const message = last ? `Поздравляю! Звезда за попытку. Я добавил к записи от ${formatDay(last.date)} твою отметку «${last.journey.outcome}». Учту её в отчётах вместе с заданием.`
    : links.cards.length ? 'Нашёл кое-что интересное. Проверь, похоже ли это на твой опыт.'
    : repeated ? `${repeated.context} Поздравляю, есть что сравнить! Похоже на закономерность?`
    : !remaining ? 'Поздравляю! У нас уже достаточно событий для сравнения. Выбери, что тебе интересно узнать.'
    : week.length ? 'Начало есть! Вспомни ещё один момент, когда всё сложилось по-другому. Так я смогу сравнить твои реакции.'
      : 'Вспомни один момент дня. Что случилось и как тебе было? Я соберу такие моменты за семь дней.';
  return <>
    <div className="week-panel clay-raised-sm">
      <Meter data={data} detail />
      <div className="week-progress-tools">
        <button type="button" onClick={() => onPath('levels')}>Мои 5 уровней <ChevronRight size={14} /></button>
        <button type="button" onClick={() => onPath('steps')}>Маленький шаг <ChevronRight size={14} /></button>
      </div>
      <div className="week-guide">
        <img src={last || !remaining ? diarySmile : diaryFace} width="68" height="68" alt="" />
        <p>{message}</p>
      </div>
      <EmberButton links={links} open={open} />
      {pending && <button className="ui-button ui-button--primary" onClick={onCheck}>Как прошло задание?</button>}
      <button className="ui-button ui-button--secondary" aria-haspopup="dialog" onClick={() => open('cards')}>
        {repeated ? 'Сравнить ситуации' : 'Открыть карту дня'} <ArrowRight size={17} />
      </button>
    </div>
    {data.steps.length > 0 && <section className="ui-card week-records">
      <ClayText as="h3" text="Маленькие шаги" />
      {data.steps.map(row => <button key={row.day} className="ui-row" onClick={() => onGo({
        tab: 'diary', date: today, compose: true, card: 'habit-' + row.day,
        question: 'Твой шаг «' + row.action + '». ' + row.outcome + '. Что произошло?',
      })}>
        <span className="ui-secondary">{formatDay(row.day)}</span>
        <span>{row.action}<small>{row.outcome} · В дневник</small></span><ChevronRight size={16} />
      </button>)}
      <p className="ui-muted">Эти отметки останутся на устройстве. Добавь событие в дневник, чтобы оно вошло в отчёт.</p>
    </section>}
    <WeekReports type={type} onSelect={onSelect} data={data} today={today} onGo={onGo} open={open} />
    {week.length > 0 && <section className="ui-card week-records">
      <ClayText as="h3" text="Твои события" />
      {week.map(entry => <button key={entry.id} className="ui-row" onClick={() => onEntry(entry)}>
        <span className="ui-secondary">{formatDay(entry.date)}</span>
        <span><b>{situationLabel(entry)}</b>
          {entry.journey?.step && <small>{entry.journey.outcome || 'Задание принято'}</small>}
        </span>
        <ChevronRight size={16} />
      </button>)}
    </section>}
  </>;
}

function CardIcon() {
  return <span className="day-card-icon" aria-hidden="true"><img src={star} alt="" /></span>;
}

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

function DailyCards({ visible, week, today, onGo, onClose, compare, links }) {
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
  const deck = [...weekCards(week, profile, today), ...links.cards];
  const [history, setHistory] = useState(() => [compare && deck.find(c => c.id.startsWith('pair-'))?.id || 'day']);
  const card = deck.find(c => c.id === history.at(-1)) ?? deck[0];
  const mascot = <DiaryMascot key={card.id} initial={card.id === 'day' ? 'curious' : 'joy'} active={visible} />;
  function draw() {
    // Без повторов до исчерпания колоды. Сначала даём увидеть связи с записями.
    let rest = deck.filter(c => !history.includes(c.id));
    const reset = !rest.length;
    if (reset) rest = deck.filter(c => c !== card);
    const insights = rest.filter(c => c.ai);
    const related = rest.filter(c => c.dates?.length && (c.focus || c.id.startsWith('pair-')));
    const pool = insights.length ? insights : related.length ? related : rest;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setHistory(reset ? [card.id, next.id] : [...history, next.id]);
    window.Telegram.WebApp.HapticFeedback?.selectionChanged();
  }
  return createPortal(
    <dialog ref={dialog} className="day-dialog" aria-label="Карта дня"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="day-card">
        <header>
          {compact ? mascot : <CardIcon />}
          <ClayText as="h2" tabIndex={-1} text="Карта дня" />
          <button type="button" className="ui-icon-button" aria-label="Закрыть" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="day-card-content" key={card.id} aria-live="polite">
          <section>
            <p className="ui-secondary">{card.ai && (import.meta.env.BASE_URL === '/test/' && isGuest() ? 'Пример связи · ' : 'Предположение ИИ · ')}{(card.dates || [today]).map(formatDay).join(' · ')}</p>
            {!compact && mascot}
            {card.id !== 'day' && <ClayText as="h3" text={card.title} />}
            <p className="ui-secondary">{card.context}</p>
            <CardSources card={card} week={week} />
            <strong>{card.question}</strong>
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

function JournalActions({ onPick, onPath }) {
  const [more, setMore] = useState(false);
  const items = [
    [book, 'Подобрать тест', 'О чём думаешь?', onPick],
    [anya, 'История Ани', 'От первой паузы до отчёта', () => onPath('story')],
    [diarySmile, 'Как это работает', 'О разгрузке и маленьких шагах', () => onPath('method')],
  ];
  return <>
    <div className="journal-actions" role="group" aria-label="Действия дневника">
      <button type="button" onClick={() => onPath('night')}><img src={moon} alt="" width="30" height="30" />Перед сном</button>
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

const titles = { week: 'Моя неделя', cards: 'Карты дневника', sample: 'Примеры отчётов', links: 'Связи недели' };

export default function JournalDay({ active, covered, placeholder, diary, today, onEntry, onCheck, onPick, request, children }) {
  const { navigate, openPath } = useAppNav();
  const [page, setPage] = useState(null);
  const [handled, setHandled] = useState(null);
  const openingWeek = request?.weekPage && request.id !== handled && Object.hasOwn(titles, request.weekPage);
  if (openingWeek) {
    setHandled(request.id);
    setPage({ name: request.weekPage });
  }
  // Вкладка остаётся смонтированной. Смена даты во время записи сама по себе
  // не должна прерывать диалог, проверяем карту только на входе и при возврате.
  const visible = useSyncExternalStore(listenVisibility, isVisible);
  const visiting = active && visible;
  const [wasVisiting, setWasVisiting] = useState(false);
  if (visiting !== wasVisiting) {
    setWasVisiting(visiting);
    const direct = openingWeek || request?.checkStep || request?.question || request?.focus || request?.freshDraft;
    if (visiting && !covered && !page && !direct && dailyCardDue(currentUser()?.id, dayKey(new Date()))) {
      setPage({ name: 'cards' });
    }
  }

  const [type, setType] = useState(REPORT_TYPES[0]);
  const { log, task } = useJourney();
  const days = recentDays(log, today);
  const steps = days.filter(day => day.action && day.outcome).reverse();
  const data = { ...weekProgress(diary.entries, today), steps };
  const links = useEmberLinks(data.week, today);
  const hasStep = diary.pendingStep || (task && !task.outcome && days.some(d => d.day === task.day));
  const close = () => setPage(null);
  const go = target => { close(); navigate(target); };
  const playground = import.meta.env.BASE_URL === '/test/';
  const path = target => {
    close();
    openPath(playground ? target : { name: target, pending: !!diary.pendingStep });
  };
  const check = () => { close(); onCheck(); };
  const open = target => setPage(page?.from?.name === target ? page.from : { name: target, from: page });
  const back = () => setPage(page.from ?? null);
  const cardsOpen = page?.name === 'cards';
  const screen = cardsOpen ? page.from : page;
  const follow = entry => { close(); onEntry(entry); };
  return <>
    {placeholder || <>
      {!playground && children}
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
      {playground && <>
        {children}
        <JournalActions onPick={onPick} onPath={path} />
      </>}
    </>}
    {!placeholder && screen && <Page key={screen.name} title={titles[screen.name]} onBack={back}>
      <div className="week-page">
        {screen.name === 'week' && <WeekDetails data={data} today={today} pending={diary.pendingStep}
          open={open} onPath={path} onGo={go} onEntry={follow} onCheck={check} type={type} onSelect={setType} links={links} />}
        {screen.name === 'links' && <EmberLinks week={data.week} today={today} onGo={go} open={open} links={links} />}
        {screen.name === 'sample' && <WeekExamples type={type} onSelect={setType} open={open} />}
      </div>
    </Page>}
    {active && cardsOpen && <DailyCards visible={visible} week={data.week} today={today} onGo={go} onClose={back}
      compare={screen?.name === 'week' && !links.cards.length} links={links} />}
  </>;
}
