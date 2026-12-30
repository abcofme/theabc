import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { setJourney } from '../path/journey';
import { milestones } from './steps';
import './first-steps.css';

// У каждого этапа уже есть Дневник, вопрос и настоящие элементы управления.
// Встраиваем подсказку в его реплику. Историей и фокусом управляет сам экран.
export default function FirstSteps({ step, close }) {
  const [bubble, setBubble] = useState(null);
  const { stage } = step;
  const topicStart = import.meta.env.BASE_URL === '/test/' && stage === 'start';
  useLayoutEffect(() => {
    const pane = document.querySelector('.app-main[data-tab="diary"]');
    if (!pane) return;
    // Редактор загружается отдельно от вкладки и может появиться позже.
    const watch = new MutationObserver(find);
    function find() {
      const node = pane.querySelector(`[data-journal] .quest[data-stage="${stage}"] .dialog-bubble`);
      if (node && !node.closest('.mode-welcome')) {
        watch.disconnect();
        setBubble(node);
      }
    }
    watch.observe(pane, { childList:true, subtree:true });
    find();
    return () => watch.disconnect();
  }, [stage]);

  useLayoutEffect(() => {
    if (!bubble) return;
    if (stage === 'start') setJourney({ tourSeen:true });
    const scene = topicStart && bubble.closest('.q-start');
    const chosen = event => {
      if (event.target.closest('.q-tile, .mode-choice')) close();
    };
    if (scene) scene.addEventListener('click', chosen);
    const onKey = event => {
      if (event.key === 'Escape' && !event.isComposing) close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      if (scene) scene.removeEventListener('click', chosen);
      document.removeEventListener('keydown', onKey);
    };
  }, [bubble, close, stage, topicStart]);

  if (!bubble) return null;
  const done = step.index === milestones.length;
  return <>
    {createPortal(<div className="first-steps">
      {topicStart ? <strong>Знакомство с дневником</strong> : <ol aria-label="Знакомство с дневником">
        {milestones.map(({ title }, i) => <li key={title}
          aria-current={i === step.index ? 'step' : undefined} data-done={i < step.index}>
          <span>{i < step.index ? <Check aria-label="Готово" /> : i+1}</span>{title}
        </li>)}
      </ol>}
      <button type="button" onClick={close}>{topicStart ? 'Понятно' : done ? 'Закрыть' : 'Пропустить'}</button>
    </div>, bubble.parentElement)}
    {createPortal(<div className="first-hint" role="status">
      {step.greeting && <strong>{step.greeting}</strong>}
      <span>{topicStart ? 'Выбери тему. Я могу выслушать или помочь найти решение.' : step.copy}</span>
    </div>, bubble)}
  </>;
}
