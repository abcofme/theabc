import { useLayoutEffect, useRef } from 'react';
import { useBackHandler } from '../../navigation/backStack';
import { ideas } from '../path/observations';
import EntryForm from '../diary/EntryForm';
import { Start, Pause, Insight } from './Scenes';
import { Finish } from './Finish';
import Mark from './Record.jsx';
import '../diary/guide-editor.css';
import './quest.css';

// Это одна из реплик в сегодняшнем дневнике. Вкладка, календарь, огонёк,
// редактор и сохранённые диалоги у знакомства и обычной записи общие.
export default function DiaryGuide({ guide, today, active, diary, covered }) {
  const { run, next, settle, onBack, onSaved, restart, lost } = guide;
  const { stage, entryId, concern, focus } = run;
  const panel = useRef(null);
  const writing = stage === 'thought' || (stage === 'record' && !entryId);
  useBackHandler(active && !covered && (writing || ['pause','insight'].includes(stage)), onBack, { keepLayout: true });
  useLayoutEffect(() => {
    const box = panel.current;
    const pane = box.closest('.app-main');
    const journal = box.closest('[data-journal]');
    if (!active || !pane || !journal) return;
    // У обычной формы размер выбирает fitJournal. Подсказкам без поля
    // ввода оставляем ту же короткую строку календаря и огонька.
    const low = window.matchMedia('(max-height: 660px)');
    const arrange = () => {
      if (!writing) journal.dataset.fit = low.matches ? 'minimal' : 'short';
    };
    arrange();
    low.addEventListener('change', arrange);
    pane.scrollTop = 0;
    const fit = () => {
      if (writing || ['start','week'].includes(stage) || box.querySelector('input:focus')) return;
      const height = pane.clientHeight;
      const rect = box.getBoundingClientRect();
      const top = rect.top - pane.getBoundingClientRect().top;
      if (top > 0 && top + rect.height > height) {
        pane.scrollTop += Math.min(top, top + rect.height - height + 10);
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => {
      observer.disconnect();
      low.removeEventListener('change', arrange);
      if (!writing) delete journal.dataset.fit;
    };
  }, [active, stage, entryId, run.resting, writing]);

  const save = async (text, options) => {
    const id = await diary.addEntry(today, text, options, { guided:true });
    onSaved(id);
  };
  return <section className="ui-card dialog-box quest" ref={panel} aria-label="Подсказки дневника" data-stage={stage}>
    {lost && <p className="ui-secondary" role="alert">Текст доступен до обновления страницы.</p>}
    {stage === 'start' && <Start pause={guide.pause} choose={value => next('thought', { concern:value, before:null, action:null, after:null, focus:null })} />}
    {writing && <EntryForm key={stage} journal quick guide={guide} draftKey={'guide:' + run.runId}
      focus={stage === 'record' ? focus : null}
      question={stage === 'record' ? focus?.question || ideas[concern][0] : undefined}
      onSubmit={save} />}
    {stage === 'pause' && <Pause run={run} next={settle} back={onBack} />}
    {stage === 'insight' && <Insight run={run} today={today} next={next} back={onBack} />}
    {stage === 'record' && entryId && <Mark concern={concern} entryId={entryId} onDone={() => next('step')} />}
    {['step','return','week'].includes(stage) &&
      <Finish key={stage} run={run} today={today} next={next} restart={restart} pause={guide.pause}
        onUpdate={diary.loadOverview} active={active} />}
  </section>;
}
