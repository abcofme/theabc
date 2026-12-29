import { useMemo, useState } from 'react';
import { formatDay } from './reportTypes';
import { confirmPair, suggestPair } from './priorityMatches';

function EntryChoice({ rows, label, chosen, onChange, disabled }) {
  return <label>
    <span className="ui-muted">{label}</span>
    <select className="ui-input" value={chosen?.id ?? ''} disabled={disabled}
      onChange={event => onChange(Number(event.target.value))}>
      <option value="">Выбрать запись</option>
      {rows.map(row => <option key={row.id} value={row.id}>{formatDay(row.date)} · {row.event}</option>)}
    </select>
    {chosen && <span className="values-event">{chosen.event}<b>{chosen.value}</b></span>}
  </label>;
}

export default function ValuesCompare({ rows, pairs, onChange, disabled }) {
  const [picked, pick] = useState(null);
  const options = rows.filter(row => row.value);
  const suggested = useMemo(() => suggestPair(rows), [rows]);
  if (options.length < 2) return null;
  const [a, b] = picked ?? suggested ?? [];
  const first = options.find(row => row.id === a);
  const second = options.find(row => row.id === b);
  const same = a === b && !!first;
  const confirmed = pairs.find(p => [p.first.id, p.second.id].every(id => id === a || id === b));
  return <section className="values-compare">
    <h4>Похожи ли ситуации?</h4>
    <p className="ui-secondary">{!picked && suggested ? 'В записях есть общие детали. Проверь, можно ли их сопоставить.'
      : 'Выбери два момента, которые хочешь сравнить.'}</p>
    <EntryChoice label="Первый момент" rows={options} chosen={first} disabled={disabled} onChange={id => pick([id, b])} />
    <EntryChoice label="Второй момент" rows={options} chosen={second} disabled={disabled} onChange={id => pick([a, id])} />
    {same && <p role="status">Выбери две разные записи.</p>}
    {confirmed ? <p role="status">Эта пара уже войдёт в отчёт.</p>
      : pairs.length < 8 && <button type="button" className="ui-button ui-button--secondary"
        disabled={disabled || same || !first || !second}
        onClick={() => onChange([...pairs, confirmPair(first, second)])}>Да, сравнить в отчёте</button>}
    {first && second && !confirmed && <button type="button" disabled={disabled} className="ui-button ui-button--quiet"
      onClick={() => pick([])}>Пропустить эту пару</button>}
    {pairs.map(pair => {
      const label = ref => {
        const row = options.find(r => r.id === ref.id);
        return formatDay(row.date) + ' · ' + row.value;
      };
      return <button type="button" className="values-pair" key={pair.first.id + '-' + pair.second.id}
        disabled={disabled} onClick={() => onChange(pairs.filter(p => p !== pair))}>
        <span>{label(pair.first)} ↔ {label(pair.second)}</span><b>Убрать</b>
      </button>;
    })}
  </section>;
}
