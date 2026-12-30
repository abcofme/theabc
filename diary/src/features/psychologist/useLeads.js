import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../utils/api';
import { listLeads, mergeLead, removeLead, saveLead } from './standCrm.js';

export function useLeads(owner) {
  const [rows, setRows] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  const writing = useRef(false);
  const channel = useRef(null);

  const refresh = useCallback(async () => {
    if (writing.current || document.hidden) return;
    const request = listLeads(api);
    pending.current = request;
    try {
      const current = await request;
      if (request !== pending.current) return;
      setRows(current);
      setLoadError(false);
    } catch {
      if (request === pending.current) setLoadError(true);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const incoming = setInterval(refresh, 15000);
    // В соседнюю вкладку отправляется только сигнал, заявки она запрашивает сама.
    if (typeof BroadcastChannel === 'function') {
      channel.current = new BroadcastChannel('azbuka:cabinet:' + import.meta.env.BASE_URL + owner);
      channel.current.onmessage = refresh;
    }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(first);
      clearInterval(incoming);
      pending.current = null;
      channel.current?.close();
      channel.current = null;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [owner, refresh]);

  const update = async (item, remove) => {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    const request = remove ? removeLead(api, item) : saveLead(api, item);
    pending.current = request;
    try {
      const saved = await request;
      if (request !== pending.current) return false;
      setRows(current => remove ? current.filter(row => row.id !== item.id) : mergeLead(current, saved));
      channel.current?.postMessage('changed');
      return true;
    } finally {
      writing.current = false;
      setBusy(false);
      if (request === pending.current) refresh();
    }
  };

  return { rows, busy, loadError, refresh, update };
}
