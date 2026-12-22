import { useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import ClayText from '../../components/ClayText';
import { ArrowRight, ChevronDown } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import { REPORT_TYPES } from '../reports/reportTypes';
import calendar from '../../assets/reports/memory-calendar.webp';
import { dayKey, daysLabel } from './utils';
import { TOPICS, candidates, entryText, isTopic, markEntry, nextForGoal, otherDays, playable } from './memory';
import { PlanCheck, PlanEditor } from './MemoryPlan';
import './reports-banner.css';

const dateLabel = day => format(parseISO(day), 'd MMM', { locale: ru });
const reportName = key => REPORT_TYPES.find(item => item.id === key).shortTitle;

function Week({ today, entries }) {
  const dates = new Set(entries.map(entry => entry.date));
  const week = Array.from({ length: 7 }, (_, i) => subDays(parseISO(today), 6 - i));
  const count = week.filter(date => dates.has(dayKey(date))).length;
  return (
    <div className="memory-week">
      <div className="memory-week__days" aria-hidden="true">
        {week.map(date => <span key={dayKey(date)} data-written={dates.has(dayKey(date)) || undefined}>
          {format(date, 'EEEEEE', { locale: ru })}
        </span>)}
      </div>
      <span>{daysLabel(count)} с записями за неделю</span>
    </div>
  );
}

function Note({ date, children, label }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="memory-note">
      <div className="memory-note__head"><strong>{date}</strong>{label && <span>{label}</span>}</div>
      <p>{!expanded && children.length > 135 ? children.slice(0, 135).trimEnd() + '…' : children}</p>
      {children.length > 135 && <button type="button" className="memory-link" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Свернуть' : 'Читать целиком'}</button>}
    </div>
  );
}

function Choices({ options, onPick }) {
  return <div className="memory-choices">
    {options.map((title, i) => <button key={title} type="button" className="ui-button ui-button--primary"
      onClick={() => onPick(i)}>{title}</button>)}
  </div>;
}

function Quiz({ question, options, correct, onReveal, children }) {
  const [answer, setAnswer] = useState(null);
  if (answer !== null) return (
    <>
      <p className="memory-answer" role="status">{answer === -1 ? 'По записям' : answer === correct ? 'Всё совпало' : 'В памяти осталось иначе'} · {options[correct]}</p>
      {children}
    </>
  );
  return (
    <>
      <p className="memory-question">{question}</p>
      <Choices options={options} onPick={i => { setAnswer(i); onReveal?.(i); }} />
      <button type="button" className="memory-link" onClick={() => { setAnswer(-1); onReveal?.(-1); }}>Не помню, покажи</button>
    </>
  );
}

function Example({ topic, children }) {
  const [ready, setReady] = useState(false);
  const { demo } = topic;
  const quotes = demo.quotes.map(([date, text]) => <Note date={date} key={date}>{text}</Note>);
  return (
    <>
      <p className="memory-caption">Пример · вымышленная неделя</p>
      {ready ? <Quiz question={demo.question} options={demo.options} correct={demo.answer}>
        {quotes}
        <p>{demo.insight}</p>
        {children}
      </Quiz> : <>
        {quotes}
        <button type="button" className="ui-button ui-button--primary" onClick={() => setReady(true)}>Проверить себя</button>
      </>}
    </>
  );
}

function Observation({ options, topic, anchor, onMark, onCancel }) {
  const [selected, setSelected] = useState(null);
  const entry = options.find(e => e.id === selected) || options[0];
  return (
    <>
      {anchor ? <details className="memory-hint">
        <summary>Вспомнить случай за {dateLabel(anchor.date)}</summary>
        <Note date={dateLabel(anchor.date)}>{entryText(anchor)}</Note>
      </details>
        : <p>Отметь одну деталь. В другой день проверим, что запомнилось.</p>}
      <Note key={entry.id} date={dateLabel(entry.date)} label={options.length > 1 &&
        <label className="memory-other">
          Другая запись <ChevronDown size={14} aria-hidden="true" />
          <select aria-label="Выбрать запись" value={entry.id} onChange={event => setSelected(Number(event.target.value))}>
            {options.map(e => <option value={e.id} key={e.id}>{dateLabel(e.date)} · {entryText(e).slice(0, 65)}</option>)}
          </select>
        </label>}>{entryText(entry)}</Note>
      <p className="memory-question">{topic.question}</p>
      <Choices options={topic.choices} onPick={choice => onMark(entry, choice)} />
      <p className="ui-muted">Отметка только для игры на этом устройстве.</p>
      {onCancel && <button type="button" className="memory-link" onClick={onCancel}>Отмена</button>}
    </>
  );
}

function ReportLink({ type, go }) {
  const { profile } = useProfile();
  const topic = TOPICS[type];
  const test = profile.categories?.flatMap(group => group.tests).find(t => t.id === topic.test.id);
  return (
    <>
      <p>{topic.promise}</p>
      <button type="button" className="ui-button ui-button--primary"
        onClick={() => go({ tab: 'profile', section: 'reports', type })}>К отчёту «{reportName(type)}»</button>
      {test && <button type="button" className="memory-link memory-test"
        onClick={() => go({ tab: 'tests', testId: test.id })}>
        <span>{topic.test.why}</span>
        <strong>{topic.test.title} · {test.passed ? 'Мой результат' : 'Пройти'}</strong>
      </button>}
    </>
  );
}

export default function AnalysisPath({ diary, memory, today, day = today, request, onNavigate }) {
  const { navigate } = useAppNav();
  const { state, change, from, archive, localOnly } = memory;
  const { topic: type, goal } = state;
  const topic = TOPICS[type];
  const root = useRef(null);
  const [mode, setMode] = useState('home');
  const [handled, setHandled] = useState(null);
  const [answer, setAnswer] = useState(null);
  const incoming = isTopic(request?.memoryType) ? request : null;

  useLayoutEffect(() => {
    if (!incoming || incoming.id === handled) return;
    setHandled(incoming.id);
    change({ topic: incoming.memoryType, hidden: false });
    setMode('report');
    requestAnimationFrame(() => root.current?.scrollIntoView({ block: 'center' }));
  }, [incoming, handled, change]);

  const go = target => {
    onNavigate?.();
    navigate(target);
  };
  const reports = () => go({ tab: 'profile', section: 'reports' });
  const available = candidates(diary.entries, from, today, day).filter(e => !diary.isPending(e.id));
  const lookup = mark => diary.entries.find(e => e.id === mark.id) || (mark.date < from && archive[mark.id]);
  const marks = state.pairs[type] || [];
  const pair = marks.filter(m => playable(lookup(m)) && !diary.isPending(m.id));
  const anchor = pair.at(-1);
  const options = otherDays(available, pair);
  const follow = nextForGoal(available, goal);
  const home = () => { setMode('home'); setAnswer(null); };
  const play = () => { setMode(goal ? 'play' : 'home'); setAnswer(null); };
  const selectTopic = key => {
    change({ topic: key });
    setAnswer(null);
    if (mode !== 'demo') setMode('home');
  };
  const savePair = marks => change({ pairs: { ...state.pairs, [type]: marks } });
  const mark = (entry, choice) => {
    savePair(markEntry(pair, entry, choice));
    play();
  };
  const savePlan = text => {
    const after = diary.entries.reduce((max, e) => Math.max(max, e.id), 0);
    change({ goal: { text, topic: type, since: today, after } });
    home();
  };
  const finishPlan = () => {
    change({ goal: null });
    setMode('done');
  };
  const startWriting = () => {
    home();
    const field = root.current?.closest('.app-screen')?.querySelector('textarea[name="text"]');
    field?.focus();
    field?.scrollIntoView({ block: 'center' });
  };
  const note = m => <Note key={m.id} date={dateLabel(m.date)}
    label={(topic.labels || topic.choices)[m.choice]}>{entryText(lookup(m))}</Note>;
  const link = (label, action) => <button type="button" className="memory-link" onClick={action}>{label}</button>;
  const button = (label, action) => <button type="button" className="ui-button ui-button--primary" onClick={action}>{label}</button>;
  const newDay = answer == null && options.some(e => e.date === day && pair.every(mark => mark.date < day));
  const otherCase = options.length > 0 && link('Похожий случай', () => setMode('pick'));
  const isPlan = mode === 'plan' || mode === 'report' || mode === 'check' || (goal && mode === 'home' && goal.topic === type);
  const showPicker = !isPlan && mode !== 'done' && mode !== 'pick';
  const showWeek = mode === 'home' && diary.entries.some(e => e.date >= from && e.date <= today) && !isPlan && pair.length < 2;
  const hide = () => { change({ hidden: true }); home(); };
  const reportLink = <ReportLink type={type} go={go} />;

  function content() {
    if (mode === 'demo') return (
      <>
        <Example key={type} topic={topic}>{reportLink}</Example>
        {link('К моим записям', play)}
      </>
    );
    if (mode === 'plan' || mode === 'report') return <PlanEditor key={type} initial={goal?.topic === type ? goal.text : null}
      replacing={goal && goal.topic !== type && reportName(goal.topic)}
      conclusion={mode === 'report' && incoming?.memoryType === type ? incoming.conclusion : null}
      topic={topic} onSave={savePlan} onCancel={home} />;
    if (mode === 'done') return (
      <>
        <p role="status">Итог в дневнике. В следующий раз можно сравнить его с новым случаем.</p>
        {button('Продолжить наблюдение', home)}
      </>
    );
    if (isPlan && goal) {
      if (mode === 'check' && follow) return (
        <>
          <Note date={dateLabel(follow.date)}>{entryText(follow)}</Note>
          <PlanCheck key={follow.id} goal={goal} onSkip={finishPlan} onCancel={home} entry={follow}
            onSave={async (entry, text) => { await diary.saveMemory(entry, text); finishPlan(); }} />
        </>
      );
      return (
        <>
          <p className="memory-caption">{reportName(goal.topic)} · мой план</p>
          <p className="memory-note">{goal.text}</p>
          {follow ? <>
            <Note date={dateLabel(follow.date)}>{entryText(follow)}</Note>
            {button('Проверить на этом случае', () => setMode('check'))}
            {link('Это другой случай', () => change({ goal: { ...goal, skipped: [...(goal.skipped || []), follow.id] } }))}
          </> : <p>Когда представится случай, запиши, что получилось. Вернёмся к этому плану после новой записи.</p>}
          <div className="memory-actions">
            {link('Изменить', () => setMode('plan'))}
            {link('Снять план', () => { change({ goal: null }); home(); })}
            {link('К игре', () => setMode('play'))}
          </div>
        </>
      );
    }
    if (diary.entries.some(e => e.date === day && diary.isPending(e.id))) return (
      <p role="status">День уже отмечен. Как только дневник ответит, можно будет выбрать деталь для сравнения.</p>
    );
    if (marks.some(m => m.date < from && !lookup(m))) return (
      <>
        <p>Загружаем отмеченную запись из дневника. Если не получается, проверь соединение.</p>
        {link('Загрузить ещё раз', () => savePair([...marks]))}
        {link('Сбросить отметки этой темы', () => savePair([]))}
      </>
    );
    if (mode === 'pick' && options.length) return <Observation topic={topic} options={options}
      anchor={anchor && lookup(anchor)} onMark={mark} onCancel={play} />;
    if (pair.length === 2) {
      const first = pair[0];
      if (!anchor.seen) return (
        <>
          <p className="memory-caption">Вспомни свою отметку за {dateLabel(first.date)}</p>
          <Quiz key={anchor.id} question={topic.question} options={topic.choices} correct={first.choice}
            onReveal={i => { setAnswer(i); savePair([first, { ...anchor, seen: true }]); }} />
          {link('Это разные случаи', () => savePair([first]))}
        </>
      );
      return (
        <>
          {answer != null && <p role="status" className="memory-answer">
            {answer === -1 ? 'Твои отметки' : answer === first.choice ? 'Всё совпало с твоей отметкой' : 'В памяти осталось иначе'}
          </p>}
          {newDay && button('Сравнить с ' + format(parseISO(day), 'd MMMM', { locale: ru }), () => setMode('pick'))}
          {pair.map(note)}
          <p className="memory-question">{topic.compare[Number(first.choice !== anchor.choice)]}</p>
          {reportLink}
          <div className="memory-actions">
            {link('Что попробовать?', () => setMode('plan'))}
            {!newDay && otherCase}
            {link('Не связано', () => { savePair([first]); play(); })}
          </div>
        </>
      );
    }
    if (anchor) return (
      <>
        <p className="memory-answer" role="status">Запись за {dateLabel(anchor.date)} отмечена для сравнения</p>
        <p>{topic.next}</p>
        {options.length ? button('Сравнить с другой записью', () => setMode('pick'))
          : button('К отчёту «' + reportName(type) + '»', () => go({ tab: 'profile', section: 'reports', type }))}
        <div className="memory-actions">
          {link('Убрать отметку', () => savePair([]))}
          {link('Пример', () => setMode('demo'))}
        </div>
      </>
    );
    if (available.length) return <Observation topic={topic} options={available} onMark={mark} />;
    return (
      <>
        <p>Один тяжёлый день может заслонить целую неделю. Записывай и обычные дни, чтобы увидеть разницу.</p>
        <p className="memory-question">{topic.promise}</p>
        {button('Попробовать на примере', () => setMode('demo'))}
        {!diary.entries.some(e => e.date === today) && link('К записи за сегодня', startWriting)}
      </>
    );
  }

  return (
    <section className="reports-banner clay-raised" ref={root} aria-label="Дневник помнит больше">
      {state.hidden ? <div className="memory-actions memory-closed">
        {link('А помнишь? · Показать', () => change({ hidden: false }))}
        {link('Все отчёты', reports)}
      </div> : <>
        <header className="reports-banner__header">
          <h2 className="text-xl leading-6 font-semibold text-balance">
            <ClayText text={isPlan ? 'Проверка в жизни'
              : mode === 'demo' || (pair.length === 2 && !anchor.seen) ? 'А помнишь?' : 'Дневник помнит больше'} />
          </h2>
          <img className="reports-banner__art" src={calendar} alt="" width="480" height="480" draggable="false" />
        </header>
        <div className="reports-banner__body">
          {showWeek && <Week today={today} entries={diary.entries} />}
          {showPicker && <label className="memory-topic">
            <span>{reportName(type)}</span><ChevronDown size={16} aria-hidden="true" />
            <select aria-label="Тема наблюдения" value={type} onChange={e => selectTopic(e.target.value)}>
              {Object.keys(TOPICS).map(key => <option key={key} value={key}>{reportName(key)}</option>)}
            </select>
          </label>}
          {content()}
          {localOnly && <p className="ui-muted" role="status">Хранилище недоступно. Игра запомнит выбор только до закрытия страницы.</p>}
          {!isPlan && goal && link('Вернуться к плану', () => { change({ topic: goal.topic }); home(); })}
          <footer className="memory-actions">
            {link('Скрыть игру', hide)}
            {link(<>Все отчёты <ArrowRight size={15} /></>, reports)}
          </footer>
        </div>
      </>}
    </section>
  );
}
