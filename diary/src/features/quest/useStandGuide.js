import { useEffect, useRef, useState } from 'react';
import { currentUser } from '../../utils/platform';
import { readJourney, recordDay, setJourney } from '../path/journey';
import { hintFor } from './context';
import { initialWords, insertQuestion, withoutQuestion } from '../diary/questions';
import { newRun, noteKey, readNote, resumeRun, writeNote } from './route';

// Навигация приложения остаётся у Shell. Здесь только состояние реплик в дневнике и тестах.
export default function useStandGuide(today, navigate, visible, setVisible) {
  const [run, setRun] = useState(() => resumeRun(readJourney().quest));
  const owner = currentUser()?.id;
  const key = noteKey(owner, run.runId);
  const [note, setNote] = useState(() => initialWords(readNote(key), run.stage === 'record' && run.focus?.question));
  const [keep, allow] = useState(() => !!readNote(key));
  const [lost, warn] = useState(false);
  const activeRun = useRef(run.runId);
  const current = () => currentUser()?.id === owner && activeRun.current === run.runId;

  useEffect(() => {
    const sync = ({ detail }) => {
      if (owner !== currentUser()?.id || activeRun.current !== detail.runId) return;
      const updated = resumeRun(detail.quest);
      activeRun.current = updated.runId;
      setRun(updated);
      if (!detail.quest) {
        setNote('');
        allow(false);
        warn(false);
      }
    };
    window.addEventListener('diary:step', sync);
    return () => window.removeEventListener('diary:step', sync);
  }, [owner]);

  const onNote = (text, save = keep) => {
    if (!current()) return;
    setNote(text);
    warn(!writeNote(key, save ? text : ''));
  };
  const toggle = value => { allow(value); onNote(note, value); };

  const next = (stage, changes = {}, patch = {}) => {
    if (!current()) return;
    const quest = { ...run, ...changes, stage };
    setJourney({ ...patch, quest });
    setRun(quest);
    if ((run.stage === 'quiz') !== (stage === 'quiz')) {
      navigate({ tab: stage === 'quiz' ? 'tests' : 'diary', guided:true, date:today, freshDraft:true });
    }
    window.Telegram.WebApp.HapticFeedback?.selectionChanged();
  };

  const begin = (quest, patch = {}) => {
    onNote('', false);
    allow(false);
    activeRun.current = quest.runId;
    setJourney({ ...patch, quest, guideHidden:false });
    setRun(quest);
    setVisible(true);
  };
  const choose = concern => {
    if (run.stage === 'start') {
      setVisible(true);
      return next('thought', { concern, action:null, focus:null }, { guideHidden:false });
    }
    if (note.trim() && !window.confirm('Начать другую тему? Текст незавершённой мысли будет удалён. Записи в дневнике останутся.')) return;
    begin({ ...newRun(), stage:'thought', concern });
  };
  const restart = () => {
    if (note.trim() && !window.confirm('Начать заново и убрать текст из этой вкладки? Сохранённые записи останутся.')) return;
    if (run.stage === 'return' && !window.confirm('Отложить текущее задание и начать новый путь? Запись останется в дневнике.')) return;
    begin(newRun(), run.stage === 'return' ? { task:null } : {});
  };

  const onBack = () => {
    switch (run.stage) {
      case 'thought': return next('start');
      case 'pause': return next('thought');
      case 'insight': return run.resting ? next('insight', { resting:false }) : next('pause');
      case 'quiz': return next('insight');
      case 'record':
        if (run.focus) onNote(withoutQuestion(note, run.focus.question));
        return next(run.focus ? 'quiz' : 'insight');
    }
  };

  const settle = ({ action }) => {
    const { concern } = run;
    recordDay(today, { unloaded:true, pauseAction:action, pauseEntryId:null, concern,
      ...(concern === 1 ? { night:true, nightAction:action, nightEntryId:null } : {}) });
    next('insight', { action, day:today }, { concern, topic:null, testId:null, goal:action });
  };
  const onSaved = (entryId, analyze) => {
    if (!current()) return;
    const row = readJourney().log?.[run.day];
    if (row?.pauseAction === run.action && !row.pauseEntryId) {
      const sameNight = run.concern === 1 && !row.nightEntryId && row.nightAction === run.action;
      recordDay(run.day, { pauseEntryId:entryId, ...(sameNight && { nightEntryId:entryId }) });
    }
    onNote('', false);
    allow(false);
    next(analyze ? 'answer' : 'step', { entryId, entryDay:today });
  };
  const onQuestion = ({ testId, question, guideKey }) => {
    onNote(insertQuestion(note, question));
    next('record', { focus:{ test_id:testId, question, guide_key:guideKey } });
  };
  const pause = () => { setVisible(false); setJourney({ guideHidden:true }); };
  return { run, note, onNote, keep, toggle, lost, next, settle, onBack, onSaved, onQuestion, restart, choose,
    onNext:() => next('pause', { hint:hintFor(note), action:null }), pause, visible };
}
