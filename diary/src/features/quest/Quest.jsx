import Answer from './Answer';
import { api } from '../../utils/api';
import { lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBackHandler } from '../../navigation/backStack';
import { ideas } from '../path/observations';
import EntryForm from '../diary/EntryForm';
import { Pause, Insight } from './Scenes';
import { Finish } from './Finish';
import '../diary/guide-editor.css';
import './quest.css';

const ModeWelcome = import.meta.env.BASE_URL === '/test/'
  ? lazy(() => import('../diary/modes/TopicWelcome'))
  : lazy(() => import('../diary/modes/ModeWelcome'));

// Это одна из реплик в сегодняшнем дневнике. Вкладка, календарь, огонёк,
// редактор и сохранённые диалоги у знакомства и обычной записи общие.
export default function DiaryGuide({ guide, openMode, today, active, diary, covered, saveTopic }) {
  const { run, next, settle, onBack, onSaved, restart, lost } = guide;
  const welcome = guide.visible === 'welcome';
  const resume = welcome && run.stage !== 'start' ? run : null;
  const { stage, entryId, concern, focus } = welcome ? { stage:'start' } : run;
  const panel = useRef(null);
  const recent = diary.entries.find(item => item.id === entryId);
  const [older, setOlder] = useState(null);
  const entry = recent || (older?.id === entryId ? older : null);
  const missing = entryId && !recent && stage !== 'week' && diary.overviewStatus !== 'loading';
  useEffect(() => {
    if (!missing) return;
    let live = true;
    api('/api/diary/' + entryId)
      .then(data => { if (live) setOlder(data); })
      .catch(e => { if (live) setOlder({ missing:entryId, removed:e.status === 404 }); });
    return () => { live = false; };
  }, [entryId, missing, stage, diary.overviewStatus]);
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
    const id = await diary.addEntry(today, text, options, { guided:true, runId:run.runId });
    onSaved(id, options?.analyze);
  };
  return <section className="ui-card dialog-box quest" ref={panel} aria-label="Подсказки дневника" data-stage={stage}>
    {lost && <p className="ui-secondary" role="alert">Текст доступен до обновления страницы.</p>}
    {stage === 'start' && <ModeWelcome key={today} openMode={openMode} choose={guide.choose} welcome={welcome}
      resume={resume} today={today} saveTopic={saveTopic} active={active} />}
    {writing && <EntryForm key={stage} journal quick guide={guide} draftKey={'guide:' + run.runId}
      focus={stage === 'record' ? focus : null}
      question={stage === 'record' ? focus?.question || ideas[concern][0] : undefined}
      onSubmit={save} />}
    {stage === 'pause' && <Pause run={run} next={settle} back={onBack} />}
    {stage === 'insight' && <Insight run={run} today={today} next={next} back={onBack} />}
    {entryId && !entry && stage !== 'week' && <div className="q-scene">
      {older?.missing === entryId ? <>
        <p>{older.removed ? 'Эта запись удалена.' : 'Не удалось загрузить запись.'}</p>
        <button className="q-option" onClick={restart}>Новая мысль</button>
        <button className="q-link" onClick={guide.pause}>К дневнику</button>
      </> : <p role="status">Открываю запись…</p>}
    </div>}
    {stage === 'answer' && entry && <Answer entry={entry} diary={diary} concern={concern} next={next} pause={guide.pause} />}
    {(stage === 'week' || (entry && ['step','return'].includes(stage))) &&
      <Finish key={stage} run={run} today={today} next={next} restart={restart} pause={guide.pause}
        diary={diary} entry={entry} active={active} />}
  </section>;
}
