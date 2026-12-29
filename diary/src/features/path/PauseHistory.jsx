import { Moon, Sun, Leaf, Trash2 } from 'lucide-react';
import { formatDay } from '../reports/reportTypes';

function Event({ icon: Icon, label, day, children }) {
  return <div>
    <strong><Icon size={18} aria-hidden="true" />{label} · <time dateTime={day}>{formatDay(day)}</time></strong>
    <p>{children}</p>
  </div>;
}

export default function PauseHistory({ rows, remove }) {
  return <ol className="pause-history">
    {rows.map(({ day, evening, morning, pause }) =>
      <li key={day + (pause ? '-pause' : morning ? '-morning' : '-night')}>
        {evening && <Event icon={Moon} label="Вечер" day={evening.day}>{evening.action || 'Вечерняя разгрузка'}</Event>}
        {morning && <Event icon={Sun} label="Утро" day={day}>{morning}</Event>}
        {morning && remove && <button type="button" className="pause-remove" aria-label={'Удалить утреннюю заметку за ' + formatDay(day)}
          onClick={() => remove(day)}><Trash2 size={17} aria-hidden="true" /></button>}
        {pause && <Event icon={Leaf} label="Пауза" day={day}>{pause}</Event>}
      </li>)}
  </ol>;
}
