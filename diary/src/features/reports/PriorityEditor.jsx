import { useState, useEffect, useRef } from 'react';
import { api } from '../../utils/api';
import heart from '../../assets/reports/my-values.webp';
import './values.css';

const stand = import.meta.env.BASE_URL === '/test/';
const options = ['Близость', 'Свобода', 'Поддержка', 'Спокойствие', 'Развитие'];

export function PriorityEditor({ row, onSaved, inline, onBusy, disabled }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(row.value);
  const [topic, setTopic] = useState(row.topic);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  async function save(clear) {
    if (busy.current || disabled) return;
    busy.current = true;
    onBusy?.(true);
    setSaving(true);
    setError('');
    try {
      const entry = await api('/api/diary/' + row.id + '/priority', { method: 'POST',
        body: { value: clear ? '' : value.trim(), topic: topic.trim(), version: row.version } });
      window.dispatchEvent(new CustomEvent('diary:priority', { detail: entry }));
      window.dispatchEvent(new Event('diary:changed'));
      onSaved({ ...row, ...entry.journey.priority, version: entry.version, automatic: false });
      setEditing(false);
    } catch (e) {
      setError(e.message || 'Не удалось сохранить ответ.');
    } finally {
      busy.current = false;
      onBusy?.(false);
      setSaving(false);
    }
  }

  return <div className="priority-editor">
    {inline && !row.value && <p>Что для тебя в этот момент было важнее всего, какие были приоритеты?</p>}
    {editing ? <>
      <label>Мой приоритет
        <input value={value} onChange={e => setValue(e.target.value)} maxLength={180}
          className="ui-input mt-1" placeholder="Например, время с семьёй" disabled={saving || disabled} />
      </label>
      <div className="priority-tags">
        {options.map(name => <button key={name} type="button" disabled={saving || disabled}
          onClick={() => setValue(name)} aria-pressed={name === value}>{name}</button>)}
      </div>
      <label>Ситуация для сравнения
        <input value={topic} onChange={e => setTopic(e.target.value)} maxLength={45}
          className="ui-input mt-1" placeholder="Например, просьба коллеги" disabled={saving || disabled} />
      </label>
      <span className="ui-muted">{stand ? 'Похожие ситуации ты выберешь при создании отчёта.' : 'Сравню записи с одинаковым названием ситуации.'}</span>
      {error && <span role="alert">{error}</span>}
      <button className="ui-button ui-button--primary" disabled={saving || disabled || !value.trim()}
        onClick={() => save(false)}>{saving ? 'Сохраняю…' : 'Сохранить приоритет'}</button>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={saving || disabled} onClick={() => setEditing(false)}>Отмена</button>
        {row.value && <button type="button" disabled={saving || disabled} onClick={() => save(true)}>Убрать из отчёта</button>}
      </div>
    </> : <>
      {row.value && <span>{row.automatic ? 'Из записи' : 'Мой приоритет'} · <b>{row.value}</b>{row.topic && ' · ' + row.topic}</span>}
      <button className="priority-open" type="button" disabled={disabled} onClick={() => {
        setValue(row.value); setTopic(row.topic); setEditing(true); setError('');
      }}>
        <img src={heart} alt="" width="34" height="34" />
        {row.value ? 'Изменить приоритет' : 'Отметить приоритет'}
      </button>
      {inline && <span className="ui-muted">Для отчёта «Мои ценности»</span>}
    </>}
  </div>;
}

export default function PriorityCard({ entry, onBusy, disabled }) {
  const [row, setRow] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (entry.journey?.priority) return;
    let active = true;
    api('/api/values?entry_id=' + entry.id).then(data => { if (active) setRow(data); })
      .catch(() => { if (active) setRow(false); });
    return () => { active = false; };
  }, [entry.id, entry.version, entry.journey?.priority, retry]);
  const data = entry.journey?.priority ? { ...entry.journey.priority, id: entry.id, version: entry.version } : row;
  if (data === false) return <button type="button" onClick={() => { setRow(null); setRetry(retry + 1); }}>Загрузить приоритет ещё раз</button>;
  if (!data) return <span role="status">Ищу твою отметку…</span>;
  return <PriorityEditor inline row={data} onSaved={setRow} onBusy={onBusy} disabled={disabled} />;
}
