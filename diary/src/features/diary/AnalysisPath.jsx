import { useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import ClayText from '../../components/ClayText';
import Modal from '../../components/Modal';
import { ArrowRight, Check, ChevronDown } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import { REPORT_TYPES } from '../reports/reportTypes';
import { TOPICS, candidates, entryText, isTopic, markEntry, nextForGoal, otherDays, playable } from './memory';
import { PlanCheck, PlanEditor } from './MemoryPlan';
import './reports-banner.css';

const dateLabel = day => format(parseISO(day), 'd MMM', { locale: ru });
const reportName = key => REPORT_TYPES.find(item => item.id === key).shortTitle;

function Art({ type }) {
  return <span aria-hidden="true" className="memory-art" data-topic={type} />;
}

function Scene({ type, title, children, reward = false }) {
  return (
    <div className="memory-scene" data-reward={reward || undefined}>
      <Art type={type} />
      <div className="min-w-0">
        {title && <ClayText as="h2" className="memory-title" text={title} />}
        {children}
      </div>
    </div>
  );
}

function Note({ date, label, children }) {
  const [expanded, setExpanded] = useState(false);
  const long = children.length > 78;
  return (
    <div className="memory-note">
      <div><strong>{date}</strong>{label && <span>{label}</span>}</div>
      <p>{long && !expanded ? children.slice(0, 78).trimEnd() + '…' : children}</p>
      {long && <button type="button" className="memory-link" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Свернуть' : 'Читать целиком'}</button>}
    </div>
  );
}

function Choices({ options, onPick }) {
  return <div className="memory-choices">
    {options.map((title, i) => <button key={title} type="button" onClick={() => onPick(i)}>{title}</button>)}
  </div>;
}

function Quiz({ type, caption, question, options, onPick }) {
  return (
    <>
      <Scene type={type} title="А помнишь?">
        <p className="memory-caption">{caption}</p>
      </Scene>
      <p className="memory-question">{question}</p>
      <Choices options={options} onPick={onPick} />
      <button type="button" className="memory-link" onClick={() => onPick(-1)}>Не помню, покажи</button>
    </>
  );
}

function Example({ type, onBack, children }) {
  const [step, setStep] = useState('read');
  const { demo } = TOPICS[type];
  if (step === 'quiz') return <Quiz type={type} caption="Игра на примере" question={demo.question} options={demo.options} onPick={setStep} />;
  const reading = step === 'read';
  return (
    <>
      <Scene type={type} title={reading ? 'Два дня' : demo.options[demo.answer]} reward={!reading}>
        <p>{reading ? 'Прочитай две записи из вымышленного дневника.' : demo.insight}</p>
      </Scene>
      <div className="memory-timeline">
        {demo.quotes.map(([day, text]) => <Note date={day} key={day}>{text}</Note>)}
      </div>
      {reading ? <>
        <button type="button" className="ui-button ui-button--primary" onClick={() => setStep('quiz')}>Проверить себя</button>
        <button type="button" className="memory-link" onClick={onBack}>К моему дневнику</button>
      </> : children}
    </>
  );
}

function Observation({ type, options, anchor, onMark, onCancel }) {
  const [selected, setSelected] = useState(null);
  const entry = options.find(e => e.id === selected) || options[0];
  const topic = TOPICS[type];
  return (
    <>
      <Scene type={type}>
        <p className="memory-caption">{reportName(type)}</p>
        <h2 className="memory-question">{topic.question}</h2>
      </Scene>
      {anchor && <details className="memory-hint">
        <summary>Вспомнить случай за {dateLabel(anchor.date)}</summary>
        <Note date={dateLabel(anchor.date)}>{entryText(anchor)}</Note>
      </details>}
      <label className="memory-entry">
        <strong>{dateLabel(entry.date)}</strong>
        <span>{entryText(entry)}</span>
        {options.length > 1 && <>
          <ChevronDown size={14} aria-hidden="true" />
          <select aria-label="Выбрать запись" value={entry.id} onChange={event => setSelected(Number(event.target.value))}>
            {options.map(e => <option value={e.id} key={e.id}>{dateLabel(e.date)} · {entryText(e).slice(0, 65)}</option>)}
          </select>
        </>}
      </label>
      <Choices options={topic.choices} onPick={choice => onMark(entry, choice)} />
      {onCancel && <button type="button" className="memory-link" onClick={onCancel}>Отмена</button>}
    </>
  );
}

function ReportLink({ type, go, secondary }) {
  const { profile } = useProfile();
  const topic = TOPICS[type];
  const test = profile.categories?.flatMap(group => group.tests).find(t => t.id === topic.test.id);
  return (
    <>
      <button type="button" className="ui-button ui-button--primary"
        onClick={() => go({ tab: 'profile', section: 'reports', type })}>К отчёту «{reportName(type)}»</button>
      <div className="memory-actions">
        {test && <button type="button" className="memory-link memory-test" title={topic.test.why}
          onClick={() => go({ tab: 'tests', testId: test.id })}>
          {test.passed ? 'Мой результат' : topic.test.title} <ArrowRight size={14} />
        </button>}
        {secondary}
      </div>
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
  const [menu, setMenu] = useState(false);
  const [handled, setHandled] = useState(null);
  const [answer, setAnswer] = useState(null);
  const incoming = isTopic(request?.memoryType) ? request : null;

  useLayoutEffect(() => {
    if (!incoming || incoming.id === handled) return;
    setMenu(false);
    setHandled(incoming.id);
    change({ topic: incoming.memoryType, hidden: false });
    setMode('report');
    requestAnimationFrame(() => root.current?.scrollIntoView({ block: 'center' }));
  }, [incoming, handled, change]);

  const go = target => {
    setMenu(false);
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
    setMenu(false);
    change({ topic: key });
    setAnswer(null);
    if (mode !== 'demo') setMode(goal ? 'play' : 'home');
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
  const link = (label, action) => <button type="button" className="memory-link" onClick={action}>{label}</button>;
  const button = (label, action) => <button type="button" className="ui-button ui-button--primary" onClick={action}>{label}</button>;
  const newDay = answer == null && options.some(e => e.date === day && pair.every(mark => mark.date < day));
  const isPlan = mode === 'plan' || mode === 'report' || mode === 'check' || (goal && mode === 'home' && goal.topic === type);
  const editing = mode === 'plan' || mode === 'report' || (mode === 'check' && follow);
  const normal = !isPlan && (mode === 'home' || mode === 'play');
  const hide = () => { change({ hidden: true }); home(); };
  const showReports = link(<>Все отчёты <ArrowRight size={15} /></>, reports);
  const menuItem = (label, action) => link(label, () => { setMenu(false); action(); });

  function content() {
    if (mode === 'demo') return (
      <Example type={type} onBack={play}>
        <ReportLink type={type} go={go} secondary={link('В дневник', play)} />
      </Example>
    );
    if (mode === 'plan' || mode === 'report') return (
      <>
        <Scene type={type} title="Твой ход"><p>{reportName(type)}</p></Scene>
        <PlanEditor key={type} initial={goal?.topic === type ? goal.text : null}
          replacing={goal && goal.topic !== type && reportName(goal.topic)}
          conclusion={mode === 'report' && incoming?.memoryType === type ? incoming.conclusion : null}
          topic={topic} onSave={savePlan} onCancel={home} />
      </>
    );
    if (mode === 'done') return (
      <>
        <Scene type={type} title="Готово!" reward><p role="status">Итог в дневнике. Он войдёт в отчёт за этот период.</p></Scene>
        {button('Продолжить', home)}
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
          <Scene type={type} title={follow ? 'Как вышло?' : 'Мой план'}><p>{goal.text}</p></Scene>
          {follow ? <>
            <Note date={dateLabel(follow.date)}>{entryText(follow)}</Note>
            {button('Проверить на этом случае', () => setMode('check'))}
            {link('Это другой случай', () => change({ goal: { ...goal, skipped: [...(goal.skipped || []), follow.id] } }))}
          </> : <>
            <p>Запиши, что получилось, когда представится случай.</p>
            <div className="memory-actions">{link('Изменить план', () => setMode('plan'))}{link('К игре', () => setMode('play'))}</div>
          </>}
        </>
      );
    }
    if (marks.some(m => m.date < from && !lookup(m))) return (
      <>
        <p>Загружаем отмеченную запись…</p>
        {link('Загрузить ещё раз', () => savePair([...marks]))}
      </>
    );
    if (mode === 'pick' && options.length) return <Observation type={type} options={options}
      anchor={anchor && lookup(anchor)} onMark={mark} onCancel={play} />;
    if (pair.length === 2) {
      const first = pair[0];
      if (!anchor.seen) return <Quiz type={type} caption={'Твоя отметка за ' + dateLabel(first.date)}
        question={topic.question} options={topic.choices}
        onPick={i => { setAnswer(i); savePair([first, { ...anchor, seen: true }]); }} />;
      const result = answer == null || answer === -1 ? 'Два дня' : answer === first.choice ? 'Совпало!' : 'Вот как было';
      return (
        <>
          <Scene type={type} title={result} reward={answer != null}>
            <p role="status">{topic.compare[Number(first.choice !== anchor.choice)]}</p>
          </Scene>
          <div className="memory-timeline">
            {pair.map(m => <details key={m.id} className="memory-line">
              <summary>
                <strong>{dateLabel(m.date)}</strong>{(topic.labels || topic.choices)[m.choice]}<ChevronDown size={13} />
                <span aria-hidden="true">{entryText(lookup(m))}</span>
              </summary>
              <p>{entryText(lookup(m))}</p>
            </details>)}
          </div>
          {newDay ? <>
            {button('Сравнить с ' + format(parseISO(day), 'd MMMM', { locale: ru }), () => setMode('pick'))}
            {link('К отчёту «' + reportName(type) + '»', () => go({ tab: 'profile', section: 'reports', type }))}
          </> : <>
            <p>{topic.promise}</p>
            <ReportLink type={type} go={go} secondary={link('Что попробовать?', () => setMode('plan'))} />
          </>}
        </>
      );
    }
    if (anchor) return (
      <>
        <Scene type={type} title="Запомнили!" reward>
          <p role="status">{topic.next}</p>
        </Scene>
        {options.length ? button('Сравнить с другой записью', () => setMode('pick'))
          : link(<>К отчёту «{reportName(type)}» <ArrowRight size={15} /></>, () => go({ tab: 'profile', section: 'reports', type }))}
      </>
    );
    if (available.length) return <Observation type={type} options={available} onMark={mark} />;
    return (
      <>
        <Scene type={type} title="А помнишь?"><p>Две записи, один вопрос. Что останется в памяти?</p></Scene>
        <div className="memory-actions memory-start">
          {button('Сыграть', () => setMode('demo'))}
          {showReports}
        </div>
      </>
    );
  }

  // Пока готовится ответ, игра уже есть в самой записи. Не показываем второй экран ожидания.
  if (normal && !menu && diary.entries.some(e => e.date === day && diary.isPending(e.id))) {
    return <div ref={root} className="memory-actions">{showReports}</div>;
  }

  return (
    <section className="reports-banner" ref={root} aria-label="Дневник помнит больше">
      {state.hidden ? <div className="memory-actions memory-closed">
        {link('А помнишь? · Показать', () => change({ hidden: false }))}
        {showReports}
      </div> : <div className="memory-face" data-topic={type}>
        {!editing && <button type="button" className="memory-more" onClick={() => setMenu(true)}
          aria-haspopup="dialog" aria-label="Сменить тему и другие действия"><span /></button>}
        <div className="memory-body" key={editing ? mode : [mode, type, anchor?.id, anchor?.seen].join('-')}>
          {content()}
          {localOnly && <p className="ui-muted" role="status">Без хранилища игра запомнит выбор только до закрытия страницы.</p>}
        </div>
      </div>}
      {menu && <Modal title="А помнишь?" onClose={() => setMenu(false)}>
        <p className="memory-caption">Выбери тему</p>
        <div className="memory-topics">
          {Object.keys(TOPICS).map(key => (
            <button type="button" key={key} aria-pressed={key === type} onClick={() => selectTopic(key)}>
              <Art type={key} />
              <span>{reportName(key)}</span>
              {key === type && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
        <div className="memory-tools">
          {goal && !isPlan && menuItem('Вернуться к плану', () => { change({ topic: goal.topic }); home(); })}
          {isPlan && goal && <>
            {menuItem('Изменить план', () => setMode('plan'))}
            {menuItem('Снять план', () => { change({ goal: null }); home(); })}
          </>}
          {normal && pair.length === 2 && <>
            {anchor.seen && newDay && menuItem('Что попробовать?', () => setMode('plan'))}
            {options.length > 0 && menuItem('Сравнить с другой записью', () => setMode('pick'))}
            {menuItem('Это разные случаи', () => { savePair([pair[0]]); play(); })}
          </>}
          {normal && marks.length > 0 && menuItem(marks.length === 1 ? 'Убрать отметку' : 'Убрать отметки этой темы', () => { savePair([]); play(); })}
          {mode !== 'demo' && menuItem('Сыграть на примере', () => setMode('demo'))}
          {showReports}
          {menuItem('Скрыть игру', hide)}
        </div>
        <p className="ui-muted mt-2">Отметки и план игры хранятся на этом устройстве. Игра бесплатная.</p>
      </Modal>}
    </section>
  );
}
