import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { addAttempt, outcomes, standSteps } from '../diary/standAttempts';
import { readJourney, recordDay } from '../path/journey';
import { recentDays } from '../path/observations';
import { formatDay } from '../reports/reportTypes';
import { compareRows } from './route';
import { Score } from './Scenes';
import flame from '../../assets/ember/still.webp';
import spark from '../../assets/ember/star.webp';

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
    <b>{pair ? same ? 'Снова тот же приоритет' : 'Одна тема, разный выбор' : 'Сегодня на первом месте'}</b>
    {pair && <p>{pair.date === own.date ? 'Сначала' : formatDay(pair.date)} · {pair.value}</p>}
    <p>{pair ? pair.date === own.date ? 'Теперь' : formatDay(own.date) : own.topic} {pair || own.topic ? '· ' : ''}{own.value}</p>
  </div>;
}

export function Finish({ run, next, today, restart, pause, diary, entry, active }) {
  const { navigate } = useAppNav();
  const { refreshProfile } = useProfile();
  const { rows, error, reload } = useValues(today, active);
  const { own, pair, same, count } = compareRows(rows ?? [], run.entryId);
  const [busy, setBusy] = useState(false);
  const [warning, warn] = useState('');
  const [outcome, choose] = useState('');
  const pending = useRef(false);
  const saved = entry?.journey || {};
  const review = !!saved.step;
  const week = run.stage === 'week' || !!saved.outcome;
  const suggestion = entry?.suggestion?.step;
  const original = run.original || run.action;
  const action = saved.step || run.action;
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
  const accept = fromReply => runOnce(async () => {
    const updated = await diary.reflect(entry, fromReply ? { action:'take', concern:run.concern }
      : { action:'plan', step:original, concern:run.concern });
    const chosen = updated.journey.step;
    if (run.concern === 1) recordDay(run.day || today, { nightAction:chosen });
    next('return', { original, action:chosen, accepted:today },
      { task:{ action:chosen, day:today, entryId:run.entryId } });
  });
  const saveAttempt = () => runOnce(async () => {
    await diary.reflect(entry, { action:'finish', outcome });
    const task = { action, day: today, entryId: run.entryId, outcome };
    const attempts = addAttempt(readJourney().log?.[today], { ...task, concern:run.concern });
    recordDay(today, { attempts, ...attempts[0] });
    next('week', { outcome }, { task });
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
    if (pair) return navigate({ tab:'reports', section:'reports', type:'values', period:'week' });
    const report = await api('/api/values', { method: 'POST', body: { report_type: 'values', period: 'week', today } });
    next(run.stage, { reportId: report.id });
    display(report);
    refreshProfile();
  });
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
    <p className="q-copy">{action}<br /><strong>{saved.outcome || run.outcome}</strong></p>
    {previous && <div className="q-bubble"><b>В прошлый раз · {formatDay(previous.day)}</b>
      {previous.action} · {previous.outcome}</div>}
    <Observation own={own} pair={pair} same={same} />
    {!own && <Score run={run} />}
    {values}
    {count > 0 && !run.reportId && <small className="ui-muted">Бесплатно · Отчёт сохранится в «Отчётах»</small>}
    {status}
    <button className="ui-button ui-button--secondary" onClick={restart}>Новая мысль <ArrowRight size={18}/></button>
    <button className="q-link" onClick={() => navigate({tab:'profile', section:'friends'})}>Подобрать карточку для друга</button>
  </div>;
  if (!review) return <div className="q-scene">
    <div className="q-heading"><img src={flame} alt="" /><h2 className="q-title">Запись готова!</h2></div>
    <Observation own={own} pair={pair} same={same} />
    <div className="q-bubble"><b>{suggestion ? 'Совет Огонька' : 'Попробуй сегодня'}</b>{suggestion || original}</div>
    <button className="ui-button ui-button--primary" disabled={busy} onClick={() => accept(!!suggestion)}>
      {suggestion ? 'Выбрать совет Огонька' : 'Беру задание'} <Check size={18}/></button>
    {suggestion && suggestion !== original && <button className="q-option" disabled={busy} onClick={() => accept(false)}>
      Оставить мой шаг · {original}</button>}
    <p className="ui-secondary">{run.concern === 1 ? 'Утром отметь, как спалось.' : 'Вернись после попытки. За любой ответ — звезда!'}</p>
    {values}
    {status}
  </div>;
  return <div className="q-scene">
    <div className="q-heading"><img src={flame} alt="" /><h2 className="q-title">{saved.attempted ? 'Как прошёл шаг?' : 'Шаг принят!'}</h2></div>
    <p className="q-copy">{action}</p>
    {run.concern === 1 && today === run.day && <p className="ui-secondary">Утром дневник спросит про сон и силы.</p>}
    {!saved.attempted ? <button className="ui-button ui-button--primary" disabled={busy}
      onClick={() => runOnce(() => diary.reflect(entry, { action:'attempt' }))}>Отметить попытку <Check size={18}/></button>
      : <><p className="ui-secondary">{saved.check}</p>{outcomes.map(s =>
      <button key={s} disabled={busy} className="q-option" aria-pressed={outcome === s} onClick={() => choose(s)}>
        {s}{outcome === s && <Check size={18} />}</button>)}</>}
    {outcome && saved.attempted ? <button className="ui-button ui-button--primary" disabled={busy} onClick={saveAttempt}>{busy ? 'Сохраняю…' : 'Добавить итог к записи'}</button>
      : <button className="q-link" disabled={busy} onClick={pause}>Вернусь позже</button>}
    <small className="ui-muted">Задание останется в «Моей неделе»</small>
    {status}
    {values}
  </div>;
}
