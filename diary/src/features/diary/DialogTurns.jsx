import { lazy, useEffect, useRef, useState } from 'react';
import DiaryMascot from '../profile/DiaryMascot';
import thinking from '../../assets/intro/diary-thinking.webp';
import thinkingMotion from '../../assets/intro/diary-thinking-motion.webp';
import './dialogue.css';

const stand = import.meta.env.BASE_URL === '/test/';
const Pondering = stand ? lazy(() => import('./Pondering')) : null;

// Дневник остаётся в DOM при переключении вкладок. Запускаем клипы только
// у видимых реплик, в том числе у сохранённых разговоров в календаре.
function DialogMascot({ initial, editor }) {
  const root = useRef(null);
  const [visible, setVisible] = useState(() => !window.IntersectionObserver);
  useEffect(() => {
    if (!window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={root} className="dialog-mascot">
    <DiaryMascot initial={initial} active={visible} lively={editor} />
  </div>;
}

export function Question({ prompt, fieldId, children, active, listening }) {
  const Text = fieldId ? 'label' : 'p';
  return <div className="dialog-question">
    <DialogMascot key={`${prompt}-${!!listening}`} initial={listening ? 'welcome' : active ? 'curious' : 'joy'}
      editor={active && !listening} />
    <div className="dialog-bubble">
      <Text htmlFor={fieldId} aria-live={active ? 'polite' : undefined}>{prompt}</Text>
      {children}
    </div>
  </div>;
}

export function SavedTurn({ entry, pending, children }) {
  const prompt = entry.journey.question || entry.journey.dialogue;
  return <>
    {stand && pending ? <p className="dialog-recall">{prompt}</p> : <Question prompt={prompt} />}
    <div className="dialog-sent">{children}</div>
  </>;
}

export function Thinking() {
  const root = useRef(null);
  useEffect(() => {
    // У длинной записи конец может оказаться за краем экрана.
    const frame = requestAnimationFrame(() => {
      const el = root.current;
      const pane = el?.closest('.app-main, .app-overlay .overflow-y-auto');
      if (!pane || !el.offsetHeight || document.activeElement?.matches('textarea')) return;
      const entry = el.closest('.diary-entry')?.getBoundingClientRect();
      const bounds = pane.getBoundingClientRect();
      if (entry && entry.top < bounds.bottom && entry.bottom > bounds.top) el.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (Pondering) return <Pondering root={root} />;
  return <div ref={root} className="dialog-thinking" role="status">
    <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={thinkingMotion} />
      <img src={thinking} alt="" width="140" height="140" draggable="false" />
    </picture>
    <div className="dialog-bubble">
      <span className="dialog-dots" aria-hidden="true"><i /><i /><i /></span>
      Думаю над ответом…
    </div>
  </div>;
}
