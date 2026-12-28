import { useState, useEffect, useCallback, useRef } from 'react';
import { eachDayOfInterval, endOfMonth, parseISO, subDays } from 'date-fns';
import { dayKey, replaceDiaryDays } from './utils';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { useGuide } from '../guide/context';
import { POLL_TIMEOUT, readWaiting, trackWaiting, readSceneOrder, rememberScene, sceneFor } from './replyGame';

const POLL_INTERVAL = 3000;

const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow';
export const overviewPath = (today) => `/api/diary/overview?today=${today}&timezone=${encodeURIComponent(localZone())}&include_pending_step=true`;

const withoutKey = (obj, key) => {
  const next = { ...obj };
  delete next[key];
  return next;
};

// Все записи дневника, загруженные в этой сессии, и действия с ними.
// Разбор новой записи запускает бэкенд; здесь мы только ждём его, опрашивая запись
export default function useDiary(today) {
  const guide = useGuide();
  const [entriesById, setEntriesById] = useState({});
  const [streak, setStreak] = useState(null);
  const [pendingStep, setPendingStep] = useState(null);
  const [overviewStatus, setOverviewStatus] = useState('loading'); // loading | ready | error
  const owner = currentUser()?.id;
  const [sceneOrder, setSceneOrder] = useState(() => readSceneOrder(owner));
  const [pending, setPending] = useState(() => readWaiting(owner)); // id записи → когда начали ждать разбор

  // Неделя и месяц пересекаются. Запоздалый ответ не должен отменять более свежие изменения.
  const revision = useRef(0);
  const updatedDays = useRef(new Map());
  const latestOverview = useRef(0);
  const replaceDays = useCallback((entries, start, end, version) => {
    const days = new Set(eachDayOfInterval({ start, end }).map(dayKey)
      .filter(day => (updatedDays.current.get(day) || 0) < version));
    days.forEach(day => updatedDays.current.set(day, version));
    setEntriesById(prev => replaceDiaryDays(prev, entries, days));
  }, []);

  const upsert = useCallback((list) => {
    list.forEach(e => updatedDays.current.set(e.date.slice(0, 10), ++revision.current));
    setEntriesById(prev => {
      const next = { ...prev };
      list.forEach(e => { next[e.id] = { ...e, date: e.date.slice(0, 10) }; });
      return next;
    });
  }, []);

  const startWaiting = useCallback((id) => {
    const start = Date.now();
    setSceneOrder(rememberScene(owner, id));
    trackWaiting(owner, id, start);
    setPending(prev => ({ ...prev, [id]: start }));
  }, [owner]);
  const stopWaiting = useCallback((id) => {
    trackWaiting(owner, id, null);
    setPending(prev => withoutKey(prev, id));
  }, [owner]);
  const finishAnalysis = useCallback((id) => {
    stopWaiting(id);
    window.dispatchEvent(new Event('diary:answered'));
  }, [stopWaiting]);

  const loadOverview = useCallback(async () => {
    const version = ++revision.current;
    latestOverview.current = version;
    try {
      const data = await api(overviewPath(today));
      if (latestOverview.current !== version) return;
      const end = parseISO(today);
      replaceDays(data.entries, subDays(end, 6), end, version);
      setStreak({ days: data.streak, best: data.best_streak, today: data.streak_today });
      setPendingStep(data.pending_step ?? null);
      setOverviewStatus('ready');
    } catch (err) {
      if (latestOverview.current !== version) return;
      console.error('Ошибка загрузки дневника:', err);
      setOverviewStatus(status => status === 'ready' ? status : 'error');
    }
  }, [today, replaceDays]);

  const loadMonth = useCallback(async (year, month) => {
    const version = ++revision.current;
    const start = new Date(year, month - 1, 1);
    const entries = await api(`/api/diary?year=${year}&month=${month}`);
    replaceDays(entries, start, endOfMonth(start), version);
  }, [replaceDays]);

  const addEntry = useCallback(async (date, text, options) => {
    const body = options ? { event: text, ...options } : { text };
    const res = await api('/api/diary', { method: 'POST', body: { date, ...body, timezone: localZone() } });
    guide?.entryAdded(res.id, res.analysis_started || !!res.trainingEntry?.observations);
    upsert([res.trainingEntry ?? res.entry ?? { id: res.id, date, event: text, reaction: '', addition: null, rating: null, portrait_match_score: null, portrait_match_explanation: null }]);
    window.dispatchEvent(new Event('diary:changed'));
    if (res.analysis_started) startWaiting(res.id);
    loadOverview(); // серия дней могла вырасти
    return res.id;
  }, [upsert, startWaiting, loadOverview, guide]);

  const reflect = useCallback(async (entry, values) => {
    try {
      const saved = await api(`/api/diary/${entry.id}/reflection`, {
        method: 'POST', body: { ...values, version: entry.version },
      });
      upsert([saved]);
      window.dispatchEvent(new Event('diary:changed'));
      await loadOverview();
    } catch (error) {
      if (error.status === 409 || error.status === 404) await loadOverview();
      throw error;
    }
  }, [loadOverview, upsert]);

  const updateEntry = useCallback(async (entry, text) => {
    const res = await api(`/api/diary/${entry.id}`, { method: 'PATCH', body: { text } });
    upsert([res.trainingEntry ?? { ...entry, event: text, reaction: '', portrait_match_score: null, portrait_match_explanation: null }]);
    window.dispatchEvent(new Event('diary:changed'));
    if (res.analysis_started) startWaiting(entry.id);
  }, [upsert, startWaiting]);

  // Дополнение не меняет запись: дописывается к ней, и дневник отвечает заново, если может
  const addAddition = useCallback(async (entry, text) => {
    const res = await api(`/api/diary/${entry.id}/addition`, { method: 'POST', body: { text } });
    upsert([res.trainingEntry ?? res.entry ?? (res.analysis_started
      ? { ...entry, addition: res.addition, portrait_match_score: null, portrait_match_explanation: null }
      : { ...entry, addition: res.addition })]);
    window.dispatchEvent(new Event('diary:changed'));
    if (res.analysis_started) startWaiting(entry.id);
  }, [upsert, startWaiting]);

  const deleteEntry = useCallback(async (id, day) => {
    await api(`/api/diary/${id}`, { method: 'DELETE' });
    guide?.entryDeleted(id);
    updatedDays.current.set(day, ++revision.current);
    setEntriesById(prev => withoutKey(prev, id));
    window.dispatchEvent(new Event('diary:changed'));
    stopWaiting(id);
    loadOverview();
  }, [stopWaiting, loadOverview, guide]);

  // Ручной разбор записи, если у неё ещё нет ответа.
  const retryAnalysis = useCallback(async (id) => {
    startWaiting(id);
    try {
      const res = await api(`/api/analyze-reaction/${id}`, { method: 'POST' });
      const entry = res.trainingEntry ?? await api(`/api/diary/${id}`);
      upsert([entry]);
    } finally {
      finishAnalysis(id);
    }
  }, [startWaiting, finishAnalysis, upsert]);

  // Опрос записей, по которым идёт разбор
  const pendingRef = useRef(pending);
  useEffect(() => { pendingRef.current = pending; }, [pending]);
  const hasPending = Object.keys(pending).length > 0;

  useEffect(() => {
    if (!hasPending) return;
    let busy = false;
    const interval = setInterval(async () => {
      if (busy) return;
      busy = true;
      const now = Date.now();
      await Promise.all(Object.entries(pendingRef.current).map(async ([id, since]) => {
        try {
          const entry = await api(`/api/diary/${id}`);
          if (pendingRef.current[id] !== since) return;
          if (entry.portrait_match_score !== null) {
            upsert([entry]);
            finishAnalysis(id);
          } else if (now - since > POLL_TIMEOUT) {
            finishAnalysis(id);
          }
        } catch (err) {
          if (err.status === 404 || now - since > POLL_TIMEOUT) finishAnalysis(id);
        }
      }));
      busy = false;
    }, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [hasPending, upsert, finishAnalysis]);

  return {
    entries: Object.values(entriesById),
    streak,
    pendingStep,
    reflect,
    overviewStatus,
    isPending: (id) => id in pending && entriesById[id]?.portrait_match_score == null,
    pauseScene: id => sceneFor(sceneOrder, id),
    loadOverview,
    loadMonth,
    addEntry,
    updateEntry,
    addAddition,
    deleteEntry,
    retryAnalysis,
  };
}
