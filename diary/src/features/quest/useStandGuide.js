import { useRef, useState } from 'react';
import { currentUser } from '../../utils/platform';
import { readJourney, recordDay, setJourney } from '../path/journey';
import { hintFor } from './context';
import { newRun, noteKey, readNote, resumeRun, writeNote } from './route';

// Навигация приложения остаётся у Shell. Здесь только состояние реплик в дневнике и тестах.
export default function useStandGuide(today, navigate, visible, setVisible) {
  const [run, setRun] = useState(() => resumeRun(readJourney().quest));
  const owner = currentUser()?.id;
  const key = noteKey(owner, run.runId);
  const [note, setNote] = useState(() => readNote(key));
  const [keep, allow] = useState(Boolean(note));
  const [lost, warn] = useState(false);
  const activeRun = useRef(run.runId);
  const current = () => currentUser()?.id === owner && activeRun.current === run.runId;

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

  const restart = () => {
    if (note.trim() && !window.confirm('Начать заново и убрать текст из этой вкладки? Сохранённые записи останутся.')) return;
    if (run.stage === 'return' && !window.confirm('Отложить текущее задание и начать новый путь? Запись останется в дневнике.')) return;
    onNote('', false);
    allow(false);
    const quest = newRun();
    activeRun.current = quest.runId;
    setJourney({ quest, ...(run.stage === 'return' ? { task:null } : {}) });
    setRun(quest);
  };

  const onBack = () => {
    switch (run.stage) {
      case 'thought': return next('start');
      case 'pause': return next('thought');
      case 'insight': return run.resting ? next('insight', { resting:false }) : next('pause');
      case 'quiz': return next('insight');
      case 'record': return next(run.focus ? 'quiz' : 'insight');
    }
  };

  const settle = ({ action, after }) => {
    const { before, concern } = run;
    recordDay(today, { before, after, concern, lastMark:'after', ...(concern === 1 ? { night:true, nightAction:action } : {}) });
    next('insight', { action, after, day:today }, { before, after, concern, topic:null, testId:null, goal:action });
  };
  const onSaved = (entryId, analyze) => {
    onNote('', false);
    allow(false);
    next(analyze ? 'answer' : 'record', { entryId });
  };
  const onQuestion = ({testId,question,guideKey}) => next('record', { focus:{ test_id:testId, question, guide_key:guideKey } });
  const pause = () => { setVisible(false); setJourney({ guideHidden:true }); };
  return { run, note, onNote, keep, toggle, lost, next, settle, onBack, onSaved, onQuestion, restart,
    onNext:fields => next('pause', { ...fields, hint:hintFor(note), action:null, after:null }), pause, visible };
}
