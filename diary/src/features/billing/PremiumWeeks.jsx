import { useState, useEffect } from 'react';
import { api } from '../../utils/api';
import { useTheme } from '../../context/theme';
import { formatDay } from '../reports/reportTypes';
import { entriesLabel } from '../diary/reportWeek';
import { compareWeeks, periods } from './weeks';

export default function PremiumWeeks() {
  const { today } = useTheme();
  const [snapshot, set] = useState(null);
  const [retry, again] = useState(0);
  useEffect(() => {
    const start = periods(today)[0].start;
    let active = true;
    api('/api/values?period=custom&start_date=' + start + '&end_date=' + today + '&today=' + today)
      .then(rows => { if (active) set({ ...compareWeeks(rows, today), today }); })
      .catch(() => { if (active) set({ failed:true, today }); });
    return () => { active = false; };
  }, [retry, today]);
  if (snapshot?.today !== today) return <p role="status">Сравниваю записи за две недели…</p>;
  if (snapshot.failed) return <button className="preview-link" onClick={() => { set(null); again(n => n+1); }}>Загрузить недели ещё раз</button>;
  const { weeks, pair } = snapshot;
  return <section className="preview-panel">
    <h3>Две недели рядом</h3>
    <div className="preview-weeks">
      {weeks.map(({start,end,count,marked}) => <div key={start}>
        <small>{formatDay(start)} — {formatDay(end)}</small>
        <b>{entriesLabel(count)}</b>
        <span>Приоритеты · {marked.length}</span>
      </div>)}
    </div>
    {pair ? <>
      <b>{pair.topic}</b>
      <p>{pair.same ? 'Обе недели на первом месте «' + pair.now + '».' : 'Сначала «' + pair.earlier + '», теперь «' + pair.now + '». Что изменилось?'}</p>
    </> : <>
      <p>Для сравнения отметь по приоритету в одной теме за обе недели.</p>
      <details className="preview-wallet">
        <summary>Пример Ани</summary>
        <p>На прошлой неделе в теме «Работа» Аня выбирала помощь коллеге. На этой — время с близкими. Она договорилась помочь со слайдами до шести и успела на прогулку.</p>
      </details>
    </>}
  </section>;
}
