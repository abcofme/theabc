import { useState, useEffect, useCallback, useRef } from 'react';
import { eachDayOfInterval, endOfMonth, parseISO, subDays } from 'date-fns';
import { dayKey, replaceDiaryDays } from './utils';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { POLL_TIMEOUT, readWaiting, trackWaiting } from './replyGame';
import { recordBody, saveRecord } from '../quest/record';
import { readJourney, setJourney } from '../path/journey';
import { stepProgress, withoutEntry } from '../quest/stepProgress';

function syncStep(owner, update) {
  if (owner !== currentUser()?.id) return;
  const state = readJourney();
  const patch = update(state);
  if (!Object.keys(patch).length) return;
  if (patch.log) patch.log = Object.fromEntries(Object.keys(patch.log).sort().slice(-90).map(d => [d, patch.log[d]]));
  setJourney(patch);
  if ('quest' in patch) window.dispatchEvent(new CustomEvent('diary:step', {
    detail:{ runId: state.quest.runId, quest: patch.quest },
  }));
}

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
  const [entriesById, setEntriesById] = useState({});
  const [streak, setStreak] = useState(null);
  const [pendingStep, setPendingStep] = useState(null);
  const [overviewStatus, setOverviewStatus] = useState('loading'); // loading | ready | error
  const owner = currentUser()?.id;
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

  useEffect(() => {
    // Уточнить приоритет можно и в самом отчёте. Обновляем версию записи для задания.
    const saved = e => upsert([e.detail]);
    // Выбор темы доступен и в меню поверх вкладки. Сразу показываем сохранённый
    // текст из ответа сервера, даже если следующий запрос за неделей задержится.
    const inserted = e => { if (e.detail?.entry) upsert([e.detail.entry]); };
    window.addEventListener('diary:priority', saved);
    window.addEventListener('diary:changed', inserted);
    return () => {
      window.removeEventListener('diary:priority', saved);
      window.removeEventListener('diary:changed', inserted);
    };
  }, [upsert]);

  const startWaiting = useCallback((id) => {
    const start = Date.now();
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

  const addEntry = useCallback(async (date, text, options, mode) => {
    let res;
    if (mode?.guided) {
      const body = recordBody({ today: date, runId:mode.runId, note: text, focus: options?.focus, analyze: options?.analyze, question: options?.dialogue_question });
      let started = false;
      const entry = await saveRecord(api, body, () => { started = true; });
      res = { id: entry.id, entry, analysis_started: started };
    } else {
      res = await api('/api/diary', { method: 'POST', body: { date, text, ...options, timezone: localZone() } });
    }
    upsert([res.entry ?? { id: res.id, date, event: text, reaction: '', addition: null, rating: null, portrait_match_score: null, portrait_match_explanation: null }]);
    window.dispatchEvent(new Event('diary:changed'));
    if (owner === currentUser()?.id) window.dispatchEvent(new Event('diary:recorded'));
    if (res.analysis_started) startWaiting(res.id);
    loadOverview(); // серия дней могла вырасти
    return res.id;
  }, [upsert, startWaiting, loadOverview, owner]);

  const reflect = useCallback(async (entry, values) => {
    try {
      const step = ['plan','take','attempt','finish','defer'].includes(values.action);
      const saved = await api(step ? '/api/guide/step/' + entry.id : `/api/diary/${entry.id}/reflection`, {
        method: 'POST', body: { ...values, version: entry.version, ...(step && { day:today }) },
      });
      upsert([saved]);
      if (step) syncStep(owner, state => stepProgress(state, saved, today));
      window.dispatchEvent(new Event('diary:changed'));
      await loadOverview();
      return saved;
    } catch (error) {
      if (error.status === 409 || error.status === 404) await loadOverview();
      throw error;
    }
  }, [loadOverview, upsert, owner, today]);

  const updateEntry = useCallback(async (entry, text) => {
    const res = await api(`/api/diary/${entry.id}`, { method: 'PATCH', body: { text } });
    upsert([{ ...entry, event: text, reaction: '', portrait_match_score: null, portrait_match_explanation: null }]);
    window.dispatchEvent(new Event('diary:changed'));
    if (res.analysis_started) startWaiting(entry.id);
  }, [upsert, startWaiting]);

  // Дополнение не меняет запись: дописывается к ней, и дневник отвечает заново, если может
  const addAddition = useCallback(async (entry, text, analyze = true) => {
    const body = { text, analyze };
    const res = await api(`/api/diary/${entry.id}/addition`, { method: 'POST', body });
    upsert([res.entry ?? (res.analysis_started
      ? { ...entry, addition: res.addition, portrait_match_score: null, portrait_match_explanation: null }
      : { ...entry, addition: res.addition })]);
    window.dispatchEvent(new Event('diary:changed'));
    if (res.analysis_started) startWaiting(entry.id);
  }, [upsert, startWaiting]);

  const deleteEntry = useCallback(async (id, day) => {
    await api(`/api/diary/${id}`, { method: 'DELETE' });
    syncStep(owner, state => withoutEntry(state, id));
    updatedDays.current.set(day, ++revision.current);
    setEntriesById(prev => withoutKey(prev, id));
    window.dispatchEvent(new Event('diary:changed'));
    stopWaiting(id);
    loadOverview();
  }, [stopWaiting, loadOverview, owner]);

  // Ручной разбор записи, если у неё ещё нет ответа.
  const retryAnalysis = useCallback(async (id) => {
    startWaiting(id);
    try {
      await api(`/api/analyze-reaction/${id}`, { method: 'POST' });
      const entry = await api(`/api/diary/${id}`);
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
    loadOverview,
    loadMonth,
    addEntry,
    updateEntry,
    addAddition,
    deleteEntry,
    retryAnalysis,
  };
}
