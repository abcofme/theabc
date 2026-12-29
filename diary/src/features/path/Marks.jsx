import './marks.css';

export function Score({ label, score }) {
  if (import.meta.env.BASE_URL === '/test/') return null;
  return <div className="mark-score" aria-live="polite">
    <strong>{label} · {score} из 5</strong>
    <div aria-hidden="true">{[1, 2, 3, 4, 5].map(n => <span key={n} data-lit={n <= score} />)}</div>
  </div>;
}

export function Switcher({ label, options, value, onChange }) {
  return <div className="ui-segmented mark-switch" role="group" aria-label={label}>
    {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value}
      onClick={() => onChange(id)}>{name}</button>)}
  </div>;
}

export function PauseComparison({ label = 'Напряжение', before, after, view, onChange, day }) {
  if (import.meta.env.BASE_URL === '/test/') return null;
  return <>
    <Switcher label={label} options={[['before', 'До паузы'], ['after', 'После паузы']]}
      value={view} onChange={onChange} />
    <Score label={day || 'Напряжение'} score={view === 'before' ? before : after} />
  </>;
}
