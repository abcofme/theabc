import { useEffect, useRef } from 'react';
import curious from '../../assets/intro/diary-curious.webp';
import asking from '../../assets/intro/diary-curious-motion.webp';
import listeningMotion from '../../assets/intro/diary-welcome-motion.webp';
import thinking from '../../assets/intro/diary-thinking.webp';
import thinkingMotion from '../../assets/intro/diary-thinking-motion.webp';
import './dialogue.css';

export function Question({ prompt, fieldId, children, active, listening }) {
  const Text = fieldId ? 'label' : 'p';
  return <div className="dialog-question">
    <picture>
      {active && <source media="(prefers-reduced-motion: no-preference)" srcSet={listening ? listeningMotion : asking} />}
      <img src={curious} alt="" draggable="false" width="98" height="112" />
    </picture>
    <div className="dialog-bubble">
      <Text htmlFor={fieldId} aria-live={active ? 'polite' : undefined}>{prompt}</Text>
      {children}
    </div>
  </div>;
}

export function SavedTurn({ entry, children }) {
  return <>
    <Question prompt={entry.journey.question || entry.journey.dialogue} />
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
