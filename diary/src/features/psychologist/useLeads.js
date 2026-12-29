import { useEffect, useState } from 'react';
import { bookGroup, groupId, leadsKey, readLeads, writeLeads } from './standCrm.js';

// Кабинет и запись на встречу могут быть открыты в двух вкладках одного профиля.
export function useLeads(owner) {
  const [data, set] = useState(() => readLeads(owner));
  useEffect(() => {
    const sync = event => {
      if (event.key === null || event.key === leadsKey(owner)) set(readLeads(owner));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [owner]);
  function update(change) {
    const current = data.stored ? readLeads(owner) : data;
    const rows = change(current.rows);
    set({ rows, stored: writeLeads(owner, rows) });
  }
  return { ...data, update };
}

export function useGroupBooking(owner) {
  const { rows, stored, update } = useLeads(owner);
  return {
    booked: rows.some(item => item.id === groupId),
    stored,
    onBook: value => update(current => bookGroup(current, value)),
  };
}
