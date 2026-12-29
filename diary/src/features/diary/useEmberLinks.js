import { useEffect, useState } from 'react';
import { useProfile } from '../../context/profile';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';

const request = (today, enabled) => api('/api/ember/links', { method: 'POST', body: { today, enabled } });

function consent(key) {
  try { return localStorage.getItem(key) === 'on'; } catch { return false; }
}

export default function useEmberLinks(week, today) {
  const { profile } = useProfile();
  const owner = currentUser()?.id;
  const key = `ember:timeweb:v1:${owner}`;
  const [preference, setPreference] = useState(() => consent(key) ? key : null);
  const enabled = !!owner && preference === key;
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const tests = (profile?.categories ?? []).flatMap(c => c.tests).filter(t => t.passed);
  // Ключ живёт только в памяти. На сервер идут дата и согласие. После правок
  // старые карточки исчезают сразу, даже когда предыдущий запрос ещё в пути.
  const revision = JSON.stringify([key, today, retry,
    week.map(e => [e.id, e.version, e.event, e.reaction, e.addition, e.journey?.outcome, e.portrait_match_score < 0]),
    tests.map(t => [t.id, t.result_text]),
  ]);
  useEffect(() => {
    const updated = e => {
      if (e.key === key || e.key === null) setPreference(consent(key) ? key : null);
    };
    window.addEventListener('storage', updated);
    return () => window.removeEventListener('storage', updated);
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timer = setTimeout(async () => {
      if (currentUser()?.id !== owner) return;
      try {
        const answer = await request(today, true);
        if (active) setResult({ ...answer, revision });
      } catch (error) {
        if (active) setResult({ status: error.status === 429 ? 'limit' : 'error', revision });
      }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, owner, revision, today]);

  const toggle = value => {
    try {
      if (value) localStorage.setItem(key, 'on');
      else localStorage.removeItem(key);
    } catch { /* Без доступа к хранилищу разрешение действует до закрытия страницы. */ }
    setPreference(value ? key : null);
    setResult(null);
    if (!value) request(today, false).catch(() => {});
  };

  const current = enabled && result?.revision === revision ? result : null;
  const cards = [];
  for (const card of current?.cards ?? []) {
    const sources = card.entryIds.map(id => week.find(e => e.id === id));
    const test = card.testId ? tests.find(t => t.id === card.testId) : null;
    if (sources.some(e => !e) || (card.testId && !test)) continue;
    cards.push({ ...card, test, dates: [...new Set(sources.map(e => e.date))], ai: true });
  }
  return {
    enabled, toggle, cards, retry: () => setRetry(n => n + 1),
    status: !enabled ? 'off' : current?.status ?? 'loading',
  };
}
