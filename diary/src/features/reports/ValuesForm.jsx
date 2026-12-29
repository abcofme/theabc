import { useState, useEffect, useRef } from 'react';
import { PERIODS, formatDay } from './reportTypes';
import { dayKey } from '../diary/utils';
import { api } from '../../utils/api';
import ValuesCompare from './ValuesCompare';
import { validPairs } from './priorityMatches';
import { PriorityEditor } from './PriorityEditor';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';

const stand = import.meta.env.BASE_URL === '/test/';

function PeriodRows({ params, onCreated }) {
  const { refreshProfile } = useProfile();
  const { navigate } = useAppNav();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [chosen, select] = useState([]);
  const [pending, setPending] = useState(null);
  const busy = useRef(false);
  useEffect(() => {
    let active = true;
    api('/api/values?' + params).then(data => { if (active) setRows(data); })
      .catch(e => { if (active) setError(e.message || 'Не удалось открыть записи.'); });
    return () => { active = false; };
  }, [params, retry]);

  if (!rows) return error ? <div role="alert">{error}
    <button className="ui-button ui-button--secondary mt-2" onClick={() => { setError(''); setRetry(retry + 1); }}>Повторить</button>
  </div> : <span role="status">Собираю записи…</span>;
  if (!rows.length) return <>
    <p>Нет записей для сравнения. Добавь событие в дневник или выбери другой период.</p>
    <button className="ui-button ui-button--primary" onClick={() => navigate({
      tab: 'diary', date: dayKey(new Date()), card: 'report-values', compose: true,
      question: 'Вспомни недавний выбор. Что для тебя в этот момент было важнее всего, какие были приоритеты?',
    })}>Записать в дневник</button>
  </>;
  const comparisons = stand ? validPairs(chosen, rows) : [];
  const count = rows.filter(r => r.value).length;
  async function generate() {
    if (busy.current || !count || pending) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      const report = await api('/api/values', { method: 'POST',
        body: { ...Object.fromEntries(new URLSearchParams(params)), report_type: 'values', ...(stand && { comparisons }) } });
      refreshProfile();
      onCreated(report);
    } catch (e) {
      setError(e.message || 'Не удалось собрать отчёт.');
      if (stand && e.status === 409) {
        select([]);
        setRows(null);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return <>
    <p aria-live="polite">Приоритеты в записях · {count} из {rows.length}</p>
    {stand ? <>
      <p className="ui-secondary">{count > 1 ? 'Для сравнения подтверди пару. Можно собрать и просто список приоритетов.'
        : 'Отметь, что было важнее всего. Для сравнения нужны два ответа.'}</p>
      <ValuesCompare rows={rows} pairs={comparisons} onChange={select} disabled={saving || !!pending} />
    </> : <p className="ui-secondary">Проверь ответы и темы ниже. Сравню похожие ситуации и покажу, где менялся твой выбор.</p>}
    {error && <span role="alert">{error}</span>}
    <button className="ui-button ui-button--primary" onClick={generate} disabled={!count || saving || !!pending}>
      {saving ? 'Собираю отчёт…' : 'Сформировать отчёт'}
    </button>
    <p className="ui-muted">Без списания листиков. В истории сохранится отдельный отчёт с выдержками из отмеченных записей.</p>
    {rows.map(row => <div key={row.id} className="priority-row">
      <b>{formatDay(row.date)}</b>
      <span>{row.event}</span>
      <PriorityEditor row={row} onBusy={stand ? busy => setPending(busy ? row.id : null) : null}
        disabled={stand && (saving || (!!pending && pending !== row.id))}
        onSaved={next => setRows(prev => prev.map(x => x.id === next.id ? next : x))} />
    </div>)}
  </>;
}

export default function ValuesForm({ initialPeriod, onCreated }) {
  const [period, setPeriod] = useState(initialPeriod);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const today = dayKey(new Date());
  const custom = period === 'custom';
  const params = new URLSearchParams({ period, today });
  if (custom) {
    params.set('start_date', start);
    if (end) params.set('end_date', end);
  }
  const query = params.toString();
  return <section className="ui-card flex flex-col gap-3">
    <h3 className="text-lg font-semibold">Период отчёта</h3>
    <div className="ui-chips" role="radiogroup" aria-label="Период">
      {PERIODS.map(([id, label]) => <button key={id} role="radio" aria-checked={period === id}
        type="button" onClick={() => setPeriod(id)}>{label}</button>)}
    </div>
    {custom && <>
      <label>С<input type="date" className="ui-input" value={start} onChange={e => setStart(e.target.value)} /></label>
      <label>По<input type="date" className="ui-input" value={end} onChange={e => setEnd(e.target.value)} /></label>
    </>}
    {custom && (!start || start > (end || today)) ? <p>Проверь даты начала и окончания.</p>
      : <PeriodRows key={query} params={query} onCreated={onCreated} />}
  </section>;
}
