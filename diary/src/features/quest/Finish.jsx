import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { addAttempt, standSteps } from '../diary/standAttempts';
import { readDemoAccess } from '../billing/previewPlans';
import { readJourney, recordDay } from '../path/journey';
import { recentDays } from '../path/observations';
import { formatDay } from '../reports/reportTypes';
import { compareRows } from './route';
import { Score } from './Scenes';
import flame from '../../assets/ember/still.webp';
import spark from '../../assets/ember/star.webp';
import heart from '../../assets/reports/my-values.webp';

function useValues(today, active) {
  const [data, set] = useState(null);
  const [retry, again] = useState(0);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const changed = () => again(n => n + 1);
    window.addEventListener('diary:priority', changed);
    api('/api/values?period=week&today=' + today)
      .then(rows => { if (live) set({ rows }); })
      .catch(() => { if (live) set({ error: true }); });
    return () => { live = false; window.removeEventListener('diary:priority', changed); };
  }, [active, today, retry]);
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

export function Finish({ run, next, today, restart, pause, onUpdate, active }) {
  const { openPath, openBilling, navigate } = useAppNav();
  const { refreshProfile } = useProfile();
  const { rows, error, reload } = useValues(today, active);
  const { own, pair, same, count } = compareRows(rows ?? [], run.entryId);
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState('');
  const [outcome, choose] = useState('');
  const pending = useRef(false);
  const review = run.stage === 'return';
  const week = run.stage === 'week';
  const demo = readDemoAccess(currentUser()?.id);
  const previous = standSteps(recentDays(readJourney().log, today)).find(row =>
    row.outcome && row.action && row.entryId !== run.entryId && row.concern === run.concern);
  const runOnce = async action => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    warn('');
    try { await action(); }
    catch (e) { warn(e.status === 404 ? 'Запись удалена. Можно начать с новой мысли.' : e.message || 'Не удалось сохранить. Попробуй ещё раз.'); }
    finally { pending.current = false; setBusy(false); }
  };
  const saveAttempt = () => runOnce(async () => {
    const text = 'Мой шаг — ' + run.action + '. После попытки — ' + outcome.toLowerCase() + '.';
    await api('/api/diary/' + run.entryId + '/memory', { method: 'POST', body: { text } });
    const task = { action: run.action, day: today, entryId: run.entryId, outcome };
    const attempts = addAttempt(readJourney().log?.[today], { ...task, concern:run.concern });
    recordDay(today, { attempts, ...attempts[0] });
    next('week', { outcome }, { task });
    onUpdate();
    window.Telegram.WebApp.HapticFeedback?.notificationOccurred('success');
  });
  const display = report => navigate({ tab:'reports', report:report.id, journeyReport:report });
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
    {warning && !week && <button className="q-link" disabled={busy} onClick={restart}>Новая мысль</button>}
  </>;
  const values = (count > 0 || run.reportId) ? <button className={week ? 'ui-button ui-button--primary' : 'q-link'}
    disabled={busy} onClick={saveReport}>
    {busy ? 'Сохраняю…' : run.reportId ? 'Открыть «Мои ценности»' : pair ? 'Сравнить в «Моих ценностях»' : 'Собрать «Мои ценности»'}
    <ArrowRight size={17} />
  </button> : rows && <button className="q-link" onClick={() => navigate({ tab:'reports', type:'values', period:'week' })}>
    Отметить приоритет <ArrowRight size={16} /></button>;
  if (week) return <div className="q-scene q-finish">
    <div className="q-heading"><img src={spark} alt="" /><h2 className="q-title">Звезда за попытку!</h2></div>
    <p className="q-copy">{run.action} · {run.outcome}</p>
    {previous && <div className="q-bubble"><b>В прошлый раз · {formatDay(previous.day)}</b>
      {previous.action} · {previous.outcome}</div>}
    <Observation own={own} pair={pair} same={same} />
    {!own && <Score run={run} />}
    {values}
    {count > 0 && !run.reportId && <small className="ui-muted">Бесплатно · Отчёт сохранится в «Отчётах»</small>}
    {status}
    <button className="ui-button ui-button--secondary" onClick={restart}>Новая мысль <ArrowRight size={18}/></button>
    {premium}
    <button className="q-link" onClick={() => navigate({tab:'profile', section:'friends'})}>Подобрать карточку для друга</button>
  </div>;
  if (!review) return <div className="q-scene">
    <div className="q-heading"><img src={flame} alt="" /><h2 className="q-title">Запись готова!</h2></div>
    <Observation own={own} pair={pair} same={same} />
    <div className="q-bubble"><b>Попробуй сегодня</b>{run.action}</div>
    <button className="ui-button ui-button--primary" disabled={busy} onClick={() => next('return', { accepted:today },
      { task: { action:run.action, day:today, entryId:run.entryId } })}>Беру задание <Check size={18}/></button>
    <p className="ui-secondary">{run.concern === 1 ? 'Утром отметь, как спалось.' : 'Вернись после попытки. За любой ответ — звезда!'}</p>
    {values}
    {status}
  </div>;
  return <div className="q-scene">
    <div className="q-heading"><img src={flame} alt="" /><h2 className="q-title">Как прошёл шаг?</h2></div>
    <p className="q-copy">{run.action}</p>
    {run.concern === 1 && <button className="q-link" onClick={() => openPath('morning')}>Отметить сон и силы</button>}
    {['Стало легче','Без перемен','Стало труднее'].map(s =>
      <button key={s} disabled={busy} className="q-option" aria-pressed={outcome === s} onClick={() => choose(s)}>
        {s}{outcome === s && <Check size={18} />}</button>)}
    {outcome ? <button className="ui-button ui-button--primary" disabled={busy} onClick={saveAttempt}>{busy ? 'Сохраняю…' : 'Добавить итог к записи'}</button>
      : <button className="q-link" disabled={busy} onClick={pause}>Вернусь позже</button>}
    <small className="ui-muted">Задание останется в «Моей неделе»</small>
    {status}
    {values}
  </div>;
}
