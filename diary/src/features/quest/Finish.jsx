import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { analysisTestProgress, useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { entriesLabel } from '../diary/reportWeek';
import { addAttempt, standSteps } from '../diary/standAttempts';
import { readDemoAccess } from '../billing/previewPlans';
import { readJourney, recordDay } from '../path/journey';
import { recentDays } from '../path/observations';
import { formatDay } from '../reports/reportTypes';
import { compareRows, reportLead } from './route';
import { Score } from './Scenes';
import flame from '../../assets/ember/still.webp';
import spark from '../../assets/ember/star.webp';
import heart from '../../assets/reports/my-values.webp';
import { useBackHandler } from '../../navigation/backStack';

function useValues(today) {
  const [data, set] = useState(null);
  const [retry, again] = useState(0);
  useEffect(() => {
    let live = true;
    api('/api/values?period=week&today=' + today)
      .then(rows => { if (live) set({ rows }); })
      .catch(() => { if (live) set({ error: true }); });
    return () => { live = false; };
  }, [today, retry]);
  return { ...data, reload() { set(null); again(n => n + 1); } };
}

function Observation({ own, pair, same }) {
  if (!own) return null;
  return <div className="q-bubble">
    <b>{pair ? same ? 'Снова тот же приоритет' : 'Одна ситуация, разный выбор' : 'Сегодня на первом месте'}</b>
    {pair && <p>{pair.date === own.date ? 'Сначала' : formatDay(pair.date)} · {pair.value}</p>}
    <p>{pair ? pair.date === own.date ? 'Теперь' : formatDay(own.date) : own.topic} {pair || own.topic ? '· ' : ''}{own.value}</p>
  </div>;
}

export function Finish({ run, next, today, restart }) {
  const { openPath, openBilling, navigate } = useAppNav();
  const { profile, refreshProfile } = useProfile();
  const { rows, error, reload } = useValues(today);
  const { own, pair, same, count } = compareRows(rows ?? [], run.entryId);
  const { covered, total, nextCategory } = analysisTestProgress(profile);
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState('');
  const [outcome, choose] = useState('');
  const [preview, show] = useState(false);
  const [result, display] = useState(null);
  const pending = useRef(false);
  const review = run.stage === 'return';
  const week = run.stage === 'week' || preview;
  const marked = Boolean(run.outcome);
  const demo = readDemoAccess(currentUser()?.id);
  const previous = standSteps(recentDays(readJourney().log, today)).find(row =>
    row.outcome && row.action && row.entryId !== run.entryId && row.concern === run.concern);
  useBackHandler(preview, () => show(false));
  useBackHandler(!!result, () => display(null));
  const openWeek = () => navigate({ tab: 'diary', date: today, weekPage: 'week' });
  const runOnce = async action => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    warn('');
    try { await action(); }
    catch (e) { warn(e.status === 404 ? 'Запись удалена. Начни новый день.' : e.message || 'Не удалось сохранить. Попробуй ещё раз.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const saveAttempt = () => runOnce(async () => {
    const text = 'Мой шаг — ' + run.action + '. После попытки — ' + outcome.toLowerCase() + '.';
    await api('/api/diary/' + run.entryId + '/memory', { method: 'POST', body: { text } });
    const task = { action: run.action, day: today, entryId: run.entryId, outcome };
    const attempts = addAttempt(readJourney().log?.[today], { ...task, concern:run.concern });
    recordDay(today, { attempts, ...attempts[0] });
    next('week', { outcome }, { task });
    window.Telegram.WebApp.HapticFeedback?.notificationOccurred('success');
  });
  const saveReport = () => runOnce(async () => {
    if (run.reportId) {
      const reports = await api('/api/reports');
      const existing = reports.find(item => item.id === run.reportId);
      if (existing) return display(existing);
      next(run.stage, { reportId: null });
      warn('Отчёт удалён. Теперь можно собрать новый.');
      return;
    }
    const report = await api('/api/values', { method: 'POST', body: { report_type: 'values', period: 'week', today } });
    next(run.stage, { reportId: report.id });
    display(report);
    refreshProfile();
  });
  const premium = <button className="q-tale" onClick={() => openBilling()}>
    <img src={heart} alt="" /><span>{demo ? demo.title : 'Сравнить недели'}
      <small>{demo ? 'Premium · макет' : 'Premium · 21 день в демо'}</small></span><ChevronRight /></button>;
  const status = <>
    {error && <button className="q-link" onClick={reload}>Загрузить отметки ещё раз</button>}
    {warning && <p role="alert" className="q-copy">{warning}</p>}
  </>;
  if (result) return <div className="q-scene q-report">
    <img className="q-art" src={heart} alt="" />
    <h2 className="q-title">Мои ценности</h2>
    <div className="q-bubble">
      <b>{formatDay(result.period_start)} — {formatDay(result.period_end)}</b>
      {reportLead(result.content)}
    </div>
    <p className="q-copy">{result.content.includes('## Одна ситуация, разные приоритеты')
      ? 'В похожих ситуациях выбор менялся. Что повлияло на решение?'
      : 'Завтра отметь ещё один приоритет и сравни свой выбор.'}</p>
    <button className="q-main" onClick={() => navigate({ tab:'reports', report:result.id })}>Весь отчёт <ArrowRight /></button>
    {premium}
    <button className="q-link" onClick={() => display(null)}>{week ? 'Назад к итогу' : 'К моему шагу'}</button>
  </div>;
  if (week) return <div className="q-scene q-finish">
    <div><img className="q-art" src={marked ? spark : heart} alt="" />
      <h2 className="q-title">{marked ? 'Звезда за попытку!' : 'Твой первый итог'}</h2></div>
    {marked && <p className="q-copy">{run.action} · {run.outcome}</p>}
    {marked && previous && <div className="q-bubble"><b>В прошлый раз · {formatDay(previous.day)}</b>
      {previous.action} · {previous.outcome}</div>}
    <Observation own={own} pair={pair} same={same} />
    {!own && <Score run={run} />}
    <button className="q-bubble q-week" onClick={openWeek}>
      <img src={flame} width="60" alt="" />
      <span><b>Моя неделя <ChevronRight size={17} /></b>
        {rows && <span>{entriesLabel(rows.length)} · цель 5</span>}
        <span>Категории тестов · {covered} из {total}</span></span>
    </button>
    {(count > 0 || run.reportId) && <button className="q-main" disabled={busy} onClick={saveReport}>
      {busy ? 'Собираю…' : run.reportId ? 'Открыть отчёт' : 'Собрать «Мои ценности»'} <ArrowRight />
    </button>}
    {count > 0 && !run.reportId && <small className="q-caption">Бесплатно · Отчёт за неделю сохранится в истории</small>}
    {rows && !count && <button className="q-main" onClick={() => navigate({ tab:'reports', type:'values', period:'week' })}>
      Отметить приоритет <ArrowRight /></button>}
    {status}
    {preview ? <button className="q-option" onClick={() => show(false)}>К моему шагу</button>
      : <button className="q-option" onClick={restart}>Новая мысль <ArrowRight /></button>}
    {nextCategory && <button className="q-link" onClick={() => navigate({ tab:'tests', category:nextCategory })}>
      Следующая категория · {nextCategory}</button>}
    {(pair || marked || run.reportId) && premium}
    <button className="q-link" onClick={() => navigate({tab:'profile', section:'friends'})}>Подобрать карточку для друга</button>
  </div>;
  if (!review) return <div className="q-scene">
    <img className="q-art" src={flame} alt="" />
    <h2 className="q-title">Запись готова!</h2>
    <Observation own={own} pair={pair} same={same} />
    <div className="q-bubble"><b>Попробуй сегодня</b>{run.action}</div>
    <button className="q-main" disabled={busy} onClick={() => next('return', { accepted:today },
      { task: { action:run.action, day:today, entryId:run.entryId } })}>Беру задание <Check /></button>
    <p className="q-copy">{run.concern === 1 ? 'Утром отметь, как спалось.' : 'Вернись после попытки. За любой ответ — звезда!'}</p>
    {pair ? <button className="q-option" disabled={busy} onClick={saveReport}>
      {busy ? 'Собираю…' : run.reportId ? 'Открыть отчёт' : 'Сравнить в «Моих ценностях»'}
    </button> : <button className="q-link" onClick={() => show(true)}>Посмотреть мой итог</button>}
    {status}
  </div>;
  return <div className="q-scene">
    <img className="q-art" src={flame} alt="" />
    <h2 className="q-title">Как прошёл шаг?</h2>
    <p className="q-copy">{run.action}</p>
    {run.concern === 1 && <button className="q-chip" onClick={() => openPath('morning')}>Отметить сон и силы</button>}
    {['Стало легче','Без перемен','Стало труднее'].map(s =>
      <button key={s} disabled={busy} className="q-option" aria-pressed={outcome === s} onClick={() => choose(s)}>
        {s}{outcome === s && <Check />}</button>)}
    {outcome ? <button className="q-main" disabled={busy} onClick={saveAttempt}>{busy ? 'Сохраняю…' : 'Добавить итог к записи'}</button>
      : <button className="q-main" onClick={() => navigate({tab:'diary', date:today, freshDraft:true})}>Вернусь позже</button>}
    <small className="q-caption">Задание останется в «Моём пути»</small>
    {status}
    <button className="q-link" disabled={busy} onClick={() => show(true)}>Мой итог за неделю</button>
  </div>;
}
