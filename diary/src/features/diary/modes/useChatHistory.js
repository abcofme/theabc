import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { currentUser } from '../../../utils/platform';
import { api } from '../../../utils/api';
import { clearActiveChats } from './activeDraft';
import { answered, asEntry, resume, timeline } from './conversation';

const path = '/api/diary/conversation';
const empty = { turns: [], more: false };

export default function useChatHistory(owner, state, change, pending) {
  const [page, setPage] = useState(empty);
  const [status, setStatus] = useState('loading');
  const [revision, retry] = useState(0);
  const serial = useRef(null);

  const receive = useEffectEvent(result => {
    // Вкладку могли закрыть после отправки, пока ответ ещё шёл по сети.
    if (!pending && state.outgoing) {
      const turn = result.turns.find(t => t.messageId === state.outgoing.messageId);
      if (turn) change(answered(state, 'chat', { turn, summary: asEntry({ draft: state.draft, words: turn.words }) }));
    }
    setPage(result);
    setStatus('ready');
  });
  useEffect(() => {
    const load = () => {
      const id = Symbol();
      serial.current = id;
      api(path).then(result => {
        if (id === serial.current && currentUser()?.id === owner) receive(result);
      }).catch(() => { if (id === serial.current) setStatus('failed'); });
    };
    load();
    const refresh = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => {
      serial.current = null;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [owner, revision]);

  const older = async () => {
    const id = Symbol();
    serial.current = id;
    setStatus('paging');
    try {
      const result = await api(path + '?before=' + page.turns[0].id);
      if (id !== serial.current) return;
      setPage({ turns: [...result.turns, ...page.turns], more: result.more });
      setStatus('ready');
    } catch { if (id === serial.current) setStatus('page-error'); }
  };

  const clear = async () => {
    serial.current = null;
    await api(path, { method: 'DELETE' });
    if (currentUser()?.id !== owner) return;
    clearActiveChats(owner);
    change(resume('', ''));
    setPage(empty);
    setStatus('ready');
  };
  const turns = useMemo(() => timeline(page.turns, state.turns), [page.turns, state.turns]);
  return {
    turns, more: page.more, status, clear, older,
    reload: () => { setStatus('loading'); retry(n => n + 1); },
  };
}
