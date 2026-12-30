import './marks.css';

export function Score() { return null; }

export function Switcher({ label, options, value, onChange }) {
  return <div className="ui-segmented mark-switch" role="group" aria-label={label}>
    {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value}
      onClick={() => onChange(id)}>{name}</button>)}
  </div>;
}

export function PauseComparison() { return null; }
