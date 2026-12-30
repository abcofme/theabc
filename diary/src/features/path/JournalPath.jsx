import { useState, useEffect } from 'react';
import { Check, ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { lazyScreen } from '../../components/lazyScreen';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { overviewPath } from '../diary/useDiary';
import { addAttempt, nextActions } from '../diary/standAttempts';
import { weekProgress } from '../diary/reportWeek';
import { reportGoal, selectedGoal } from '../diary/standGoal';
import { REPORT_TYPES } from '../reports/reportTypes';
import { standLevels } from '../diary/weekCards';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import { Say } from './Pause';
import { ideas } from './observations';
import { readJourney, recordDay, setJourney } from './journey';
import useJourney from './useJourney';
import flame from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';
import './path.css';

export function Levels({ open, go, today }) {
  const { profile, isPremium } = useProfile();
  const [records, setRecords] = useState(null);
  const [error, fail] = useState(false);
  const { log, reportGoal: selected } = useJourney();
  useEffect(() => {
    let stop = false;
    api(overviewPath(today)).then(res => {
      if (!stop) setRecords({ week: weekProgress(res.entries, today).week, pending: res.pending_step });
    })
      .catch(() => { if (!stop) fail(true); });
    return () => { stop = true; };
  }, [today]);
  const entries = records?.week ?? [];
  const goal = reportGoal(profile, entries, isPremium);
  const type = selectedGoal(REPORT_TYPES, selected);
  const plan = { tab: 'diary', date: today, weekPage: 'week', weekSection: 'reports' };
  const done = standLevels(profile, entries, log, isPremium);
  const order = [
    ['Первый тест', 'Выбрать тему', { tab: 'tests' }],
    ['Запись в дневнике', 'Написать или надиктовать', { tab: 'diary', date: today, compose: true }],
    ['Попробовать шаг', records?.pending ? 'Как прошёл шаг?' : 'Уточнить задачу и отметить итог',
      records?.pending ? { tab: 'diary', date: today, checkStep: true }
        : { tab: 'diary', date: today, weekPage: 'week', weekSection: 'steps' }],
    ['Моя неделя', 'Записи · ' + entries.length + '/' + FEW_ENTRIES + ' · Категории · ' + goal.tests.covered + '/' + goal.tests.total, plan],
    ['Отчёт по дневнику', done[4] ? 'Открыть отчёты' : type.shortTitle + ' · ' + goal.status,
      done[4] ? { tab: 'reports', section: 'reports' } : goal.available
        ? { tab: 'reports', section: 'reports', type: type.id, period: 'week' } : plan],
  ];
  const next = done.indexOf(false);
  return <>
    <Say image={next === -1 ? star : flame} title={done.filter(Boolean).length + ' из 5 уровней'}>
      <p>{next === -1 ? 'Поздравляю! Можно сравнить разные периоды.' : 'Дальше · ' + order[next][0]}</p>
    </Say>
    {!records && <p role="status">{error ? 'Не удалось сверить записи за неделю.' : 'Сверяю записи…'}</p>}
    <div className="path-list">{order.map(([title, label, action], i) => <button key={title}
      data-on={!!done[i]} aria-current={i === next ? 'step' : undefined}
      onClick={() => go(action)}>
      <b>{done[i] ? <Check size={18} /> : i + 1}</b><span>{title}<small>{label}</small></span><ChevronRight size={17} />
    </button>)}</div>
    <p className="ui-secondary">Четвёртый уровень — пять записей за неделю{profile.free_access ? ' и по тесту в каждой категории' : ', по тесту в каждой категории и листики на отчёт'}. Собрать отчёт можно и с одной записью.</p>
    <button className="ui-button ui-button--secondary"
      onClick={() => go({ tab: 'reports', section: 'reports', type: 'values', period: 'week' })}>
      Мои ценности{!profile.free_access && ' · без листиков'}
    </button>
    <button className="ui-button ui-button--secondary" onClick={() => open('track')}>Сон и состояние</button>
  </>;
}

export function Steps({ today, open, go, quest, pending }) {
  const { task, concern, quest: run } = useJourney();
  const [choosing, change] = useState(!task || !!task.outcome);
  const current = task && !choosing ? task : null;
  const [topic, select] = useState(concern ?? 0);
  const choose = action => {
    setJourney({ task: { action, day: today, concern: topic } });
    change(false);
  };
  function complete(outcome) {
    setJourney({ task: { ...current, outcome } });
    const attempts = addAttempt(readJourney().log?.[today], {
      entryId: null, action: current.action, concern: current.concern ?? topic, outcome,
    });
    recordDay(today, { attempts });
  }
  if (current?.entryId && current.entryId === run?.entryId && !current.outcome) {
    return <>
      <Say image={flame} title="Как прошёл шаг?"><p>{current.action}</p></Say>
      <button className="ui-button ui-button--primary" onClick={() => open('home')}>Отметить итог в записи</button>
    </>;
  }
  return <>
    <Say image={current?.outcome ? star : flame} title={current?.outcome ? 'Попытка засчитана!' : quest ? 'Могу предложить попробовать' : 'Один шаг на сегодня'}>
      <p>{current?.outcome ? 'В «Моей неделе» появилась звезда.' : 'Попробуй и реши, что делать дальше. За попытку получишь звезду.'}</p>
    </Say>
    {pending && <button className="ui-button ui-button--primary"
      onClick={() => go({ tab: 'diary', date: today, checkStep: true })}>Отметить задание из дневника</button>}
    {current ? <section className="ui-card pause-card">
      <strong className="pause-note">{current.action}</strong>
      {current.outcome ? <p role="status">Твоё решение · {current.outcome}. Что хочется запомнить?</p> : !current.attempted ? <>
        <button className="ui-button ui-button--primary" onClick={() => setJourney({ task: { ...current, attempted: true } })}>Уже попробовал(а)</button>
        <button className="ui-button ui-button--quiet" onClick={() => go({ tab: 'diary', date: today })}>Вернуться позже</button>
      </> : <>
        <b>Что дальше?</b>
        {nextActions.map(s =>
          <button key={s} onClick={() => complete(s)} className="pause-option">{s}<ChevronRight size={16} /></button>)}
      </>}
      {current.outcome && <button className="ui-button ui-button--secondary" onClick={() => go({ tab: 'diary', date: today, weekPage: 'week', weekSection: 'steps' })}>Моя звезда у огонька</button>}
      <button className="ui-button ui-button--secondary" onClick={() => change(true)}>Выбрать новый шаг</button>
    </section> : <section className="ui-card pause-card">
      <div className="pause-pills">{['Стресс', 'Сон', 'Усталость', 'Мысли'].map((s, i) =>
        <button key={s} aria-pressed={i === topic} onClick={() => select(i)}>{s}</button>)}</div>
      <strong>{ideas[topic][0]}</strong>
      {ideas[topic].slice(1).map(s => <button key={s} className="pause-option" onClick={() => choose(s)}>{s}<ChevronRight size={16} /></button>)}
    </section>}
    <button className="ui-button ui-button--primary" onClick={() => current ?
      go({ tab: 'diary', date: today, compose: true, card: 'habit-' + current.day,
        question: 'Твой шаг «' + current.action + '». ' + (current.outcome ? current.outcome + '. ' : '') + 'Что произошло?' })
      : open('diary')}>{current ? 'Рассказать об этом дневнику' : 'Перейти в дневник'}</button>
    <p className="ui-muted">Шаги остаются на устройстве. Для отчёта по дневнику сохрани шаг в записи.</p>
  </>;
}

const Yarn = lazyScreen(() => import('./yarn/Yarn'));
const titles = { yarn: 'Выговориться', levels: 'Мои 5 уровней', steps: 'Маленький шаг' };

// Меню демонстрации и остальные экспериментальные режимы остаются на стенде.
export default function JournalPath({ initial, close }) {
  const { today } = useTheme();
  const { navigate } = useAppNav();
  const start = initial.name ?? initial;
  const [page, setPage] = useState(start);
  const go = target => { close(); navigate(target); };
  const open = key => {
    if (key === 'steps') return setPage('steps');
    if (key === 'picker') return go({ tab: 'tests' });
    if (key === 'reports') return go({ tab: 'reports', section: 'reports' });
    if (key === 'week') return go({ tab: 'diary', date: today, weekPage: 'week' });
    go({ tab: 'diary', compose: true, date: today });
  };
  const back = page === start ? close : () => setPage(start);
  const props = { today, go, open, pending: Boolean(initial?.pending) };
  return <Page key={page} title={titles[page]} onBack={back}>
    <div className="path-screen">
      {page === 'yarn' && <Yarn key={today} today={today} back={back} />}
      {page === 'levels' && <Levels {...props} />}
      {page === 'steps' && <Steps {...props} />}
    </div>
  </Page>;
}
