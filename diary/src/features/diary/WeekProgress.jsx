import { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronRight, RefreshCw, PenLine } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import { FEW_ENTRIES, formatDay, REPORT_TYPES } from '../reports/reportTypes';
import { WeekReports, WeekExamples } from './WeekReports';
import EmberLinks, { CardSources, EmberButton } from './EmberLinks';
import useEmberLinks from './useEmberLinks';
import { plural } from './utils';
import { entriesLabel, weekProgress } from './reportWeek';
import { situationLabel, weekCards } from './weekCards';
import spark from '../../assets/ember/spark.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import still from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';
import diaryFace from '../../assets/intro/diary-curious.webp';
import diarySmile from '../../assets/intro/diary-joy.webp';
import report from '../../assets/bonuses/all_tests.webp';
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
  const { week, outcomes, remaining } = data;
  const count = week.length;
  const label = count ? situationLabel(week[0]) : '';
  const topic = label === 'Запись' ? 'Ещё' : label + ' · ещё';
  const hint = !count ? 'Запиши первое событие'
    : remaining ? `${topic} ${entriesLabel(remaining)}` : `${entriesLabel(count)} за 7 дней`;
  return <span className="week-meter">
    <Flame key={count + '-' + outcomes.length} empty={!count} celebrate={outcomes.length > 0 || (detail && count > 0)} />
    <span className="week-meter__body">
      <span className="week-meter__title">
        <ClayText text="Для всех отчётов" />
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
    </span>
  </span>;
}

function WeekDetails({ data, today, pending, open, onEntry, onCheck, onGo, type, onSelect, links }) {
  const { profile } = useProfile();
  const { week, outcomes, remaining } = data;
  const last = outcomes[0];
  const repeated = !links.enabled && weekCards(week, profile, today).find(c => c.id.startsWith('pair-'));
  const message = last ? `Звезда за попытку! Я добавил к записи от ${formatDay(last.date)} твою отметку «${last.journey.outcome}». Учту её в отчётах вместе с заданием.`
    : links.cards.length ? 'Нашёл кое-что интересное. Проверь, похоже ли это на твой опыт.'
    : repeated ? `${repeated.context} Давай сравним эти два момента.`
    : !remaining ? 'Поздравляю! У нас уже достаточно событий для сравнения. Выбери, что тебе интересно узнать.'
    : week.length ? 'Начало есть! Вспомни ещё один момент, когда всё сложилось по-другому. Так я смогу сравнить твои реакции.'
      : 'Вспомни один момент дня. Что случилось и как тебе было? Я соберу такие моменты за семь дней.';
  return <>
    <div className="week-panel clay-raised-sm">
      <Meter data={data} detail />
      <div className="week-guide">
        <img src={last || !remaining ? diarySmile : diaryFace} width="68" height="68" alt="" />
        <p>{message}</p>
      </div>
      <EmberButton links={links} open={open} />
      {pending && <button className="ui-button ui-button--primary" onClick={onCheck}>Как прошло задание?</button>}
      <button className="ui-button ui-button--secondary" onClick={() => open('cards')}>
        {repeated ? 'Сравнить ситуации' : 'Открыть карту дня'} <ArrowRight size={17} />
      </button>
    </div>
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

function DailyCards({ week, today, onGo, compare, links }) {
  const { profile } = useProfile();
  const deck = [...weekCards(week, profile, today), ...links.cards];
  const [history, setHistory] = useState(() => [compare && deck.find(c => c.id.startsWith('pair-'))?.id || 'day']);
  const card = deck.find(c => c.id === history.at(-1)) ?? deck[0];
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
  return <div className="week-deck">
    <section className="ui-card week-question" key={card.id} aria-live="polite">
      <p className="ui-secondary">{card.ai && 'Предположение ИИ · '}{(card.dates || [today]).map(formatDay).join(' · ')}</p>
      <img src={card.id === 'day' ? diaryFace : diarySmile} alt="" draggable="false" width="125" height="125" />
      <ClayText as="h3" text={card.title} />
      <p className="ui-secondary">{card.context}</p>
      <CardSources card={card} week={week} />
      <strong>{card.question}</strong>
    </section>
    <button className="ui-button ui-button--primary" onClick={() => onGo({
      tab: 'diary', date: today, card: card.id, question: card.question, focus: card.focus, compose: true,
    })}><PenLine size={17} /> Ответить в дневнике</button>
    <button className="ui-button ui-button--secondary" onClick={draw}><RefreshCw size={17} /> Другая карта</button>
    {history.length > 1 && <button className="ui-button ui-button--quiet"
      onClick={() => setHistory(history.slice(0, -1))}>Предыдущая карта</button>}
  </div>;
}

const titles = { week: 'Моя неделя', cards: 'Карты дневника', sample: 'Примеры отчётов', links: 'Связи недели' };

export default function WeekProgress({ diary, today, onEntry, onCheck }) {
  const { navigate } = useAppNav();
  const [page, setPage] = useState(null);
  const [type, setType] = useState(REPORT_TYPES[0]);
  const data = weekProgress(diary.entries, today);
  const links = useEmberLinks(data.week, today);
  const count = data.outcomes.length;
  const close = () => setPage(null);
  const go = target => { close(); navigate(target); };
  const check = () => { close(); onCheck(); };
  const open = target => setPage({ name: target, from: page?.name });
  const back = page?.from ? () => setPage({ name: page.from }) : close;
  const follow = entry => { close(); onEntry(entry); };
  return <>
    <section className="week-panel clay-raised-sm" aria-label="Прогресс за неделю">
      <button type="button" className="week-summary" onClick={() => open('week')}>
        <Meter data={data} />
        {count > 0 && <span className="week-completed">{count} {plural(count, ['звезда', 'звезды', 'звёзд'])} за задания недели</span>}
      </button>
      {diary.pendingStep && <button className="week-pending" onClick={check}>Как прошло задание? <ChevronRight size={15} /></button>}
      <EmberButton links={links} open={open} />
      <div className="week-shortcuts">
        <button onClick={() => open('cards')}><img src={diaryFace} alt="" /> Карта дня</button>
        <button onClick={() => open('sample')}><img src={report} alt="" /> Примеры Ани</button>
      </div>
    </section>
    {page && <Page key={page.name} title={titles[page.name]} onBack={back}>
      <div className="week-page">
        {page.name === 'week' && <WeekDetails data={data} today={today} pending={diary.pendingStep}
          open={open} onGo={go} onEntry={follow} onCheck={check} type={type} onSelect={setType} links={links} />}
        {page.name === 'cards' && <DailyCards week={data.week} today={today} onGo={go} compare={page.from === 'week' && !links.enabled} links={links} />}
        {page.name === 'links' && <EmberLinks week={data.week} today={today} onGo={go} open={open} links={links} />}
        {page.name === 'sample' && <WeekExamples type={type} onSelect={setType} open={open} />}
      </div>
    </Page>}
  </>;
}
