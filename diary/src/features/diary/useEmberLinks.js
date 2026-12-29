import { useEffect, useState } from 'react';
import { useProfile } from '../../context/profile';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';

export default function useEmberLinks(week, today) {
  const { profile } = useProfile();
  const owner = currentUser()?.id;
  const eligible = week.filter(e => Number.isFinite(e.portrait_match_score) && e.portrait_match_score >= 0);
  const hasEntries = !!owner && eligible.length > 0;
  const [request, retrySearch] = useState(0);
  const [result, setResult] = useState(null);
  const tests = (profile?.categories ?? []).flatMap(c => c.tests).filter(t => t.passed);
  // Ключ живёт только в памяти. После правок старые карточки исчезают сразу,
  // даже когда предыдущий запрос ещё в пути.
  const revision = JSON.stringify([owner, today,
    eligible.map(e => [e.id, e.date, e.event, e.reaction, e.addition, e.journey?.note,
      e.journey?.step, e.journey?.outcome, e.portrait_match_score < 0]),
    tests.map(t => [t.id, t.result_text]),
  ]);

  useEffect(() => {
    if (!hasEntries) return;
    let active = true;
    let timer;
    const read = async (retry = true) => {
      if (!active || currentUser()?.id !== owner) return;
      try {
        const answer = await api('/api/ember/links', { method: 'POST', body: { today } });
        if (active) setResult({ ...answer, revision });
      } catch (error) {
        if (!active) return;
        if (!error.status && !navigator.onLine) {
          window.addEventListener('online', online, { once: true });
        } else if (retry && (error.status === 409 || error.status >= 500 || !error.status)) {
          timer = setTimeout(() => read(false), error.status === 409 ? 500 : 16000);
          return;
        }
        setResult({ status: error.status === 429 ? 'limit' : 'error', revision });
      }
    };
    const online = () => read();
    timer = setTimeout(read, 350);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('online', online);
    };
  }, [hasEntries, owner, revision, today, request]);

  const current = hasEntries && result?.revision === revision ? result : null;
  const cards = [];
  for (const card of current?.cards ?? []) {
    const sources = card.entryIds.map(id => eligible.find(e => e.id === id));
    const test = card.testId ? tests.find(t => t.id === card.testId) : null;
    if (sources.some(e => !e) || (card.testId && !test)) continue;
    cards.push({ ...card, test, dates: [...new Set(sources.map(e => e.date))], ai: true });
  }
  return { cards, retry: () => { setResult(null); retrySearch(n => n + 1); }, status: hasEntries ? current?.status ?? 'loading' : 'insufficient' };
}
