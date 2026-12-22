import { useCallback, useEffect, useRef, useState } from 'react';
import { parseISO, subDays } from 'date-fns';
import { currentUser } from '../../utils/platform';
import { api } from '../../utils/api';
import { dayKey } from './utils';
import { forgetEntry, readMemory, writeMemory } from './memory';

// Одно состояние у сегодняшней карточки и у открытого дня календаря.
export default function useMemory(today, reloadTick) {
  const owner = currentUser()?.id;
  const [state, setState] = useState(() => readMemory(owner));
  const latest = useRef(state);
  const [localOnly, setLocalOnly] = useState(false);
  const [archive, setArchive] = useState({});
  const from = dayKey(subDays(parseISO(today), 6));
  const pair = state.pairs[state.topic];

  const change = useCallback(patch => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setState(next);
    setLocalOnly(!writeMemory(owner, next));
  }, [owner]);
  const forget = useCallback(id => {
    change({ pairs: forgetEntry(latest.current.pairs, id) });
  }, [change]);

  // Overview содержит только неделю. Для более старых отметок берём максимум две
  // исходные записи с проверкой владельца. Сетевая ошибка не удаляет прогресс.
  useEffect(() => {
    let active = true;
    for (const mark of pair || []) {
      if (mark.date >= from) continue;
      api('/api/diary/' + mark.id).then(entry => {
        if (active) setArchive(prev => ({ ...prev, [mark.id]: { ...entry, date: entry.date.slice(0, 10) } }));
      }).catch(err => {
        if (active && err.status === 404) forget(mark.id);
      });
    }
    return () => { active = false; };
  }, [from, pair, reloadTick, forget]);

  return { state, change, from, archive, forget, localOnly };
}
