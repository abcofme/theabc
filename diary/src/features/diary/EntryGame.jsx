import { Children, createContext, isValidElement, lazy, Suspense, useContext, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '../../components/ClayIcon';
import ResultContent from '../../components/ResultContent';
import { isTestSite } from '../../utils/platform';
import ReplyPause from './ReplyPause';
import './entry-game.css';

const ReplyStep = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./ReplyStep')) : null;
const PriorityCard = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('../reports/PriorityEditor')) : null;
const Thinking = import.meta.env.BASE_URL === '/test/'
  ? lazy(() => import('./DialogTurns').then(m => ({ default: m.Thinking }))) : null;
// Смена версии записи после отметки не должна сбрасывать открытую карточку Markdown.
const StepContext = createContext(null);

const faces = {
  '': 'main',
  'Зеркало': 'mirror',
  'Мои предположения': 'ideas',
  'Что можно дополнить': 'detail',
  'Могу предложить попробовать': 'step',
  'Что проверить после': 'check',
};

// Листаем внутри дневника, учитывая меню Telegram и открытый день календаря.
// При получении ответа не возвращаем человека к записи, от которой он уже ушёл.
function fitCard(root, justArrived) {
  const pane = root.closest('.app-main, .app-overlay .overflow-y-auto');
  if (!pane || !root.clientHeight) return;
  const bounds = pane.getBoundingClientRect();
  const nav = pane.parentElement.querySelector('.clay-navigation');
  const top = bounds.top + 10;
  const bottom = (nav?.getBoundingClientRect().top ?? bounds.bottom) - 10;
  const rect = root.getBoundingClientRect();
  if (justArrived) {
    const start = root.closest('.entry-game').getBoundingClientRect().top;
    if (start < bounds.top - 10 || start > bottom - 50 || document.activeElement?.matches('textarea, [contenteditable]')) return;
  }
  const shift = Math.min(rect.top - top, Math.max(0, rect.bottom - bottom));
  if (shift) pane.scrollTop += shift;
}

function ReplyCards({ children }) {
  const [{ index: page, direction }, setPage] = useState({ index: 0, direction: 0 });
  const task = useContext(StepContext);
  const root = useRef(null);
  const touch = useRef(null);

  const cards = Children.toArray(children).filter(isValidElement);
  let stepIndex = task ? cards.findLastIndex(item =>
    /^могу предложить попробовать:?$/iu.test(item.props['data-reply-title']?.trim())
  ) : -1;
  // После дополнения дневник может предложить другой шаг. Сохраняем связь
  // отметки с исходным заданием и не приписываем её новому предложению.
  const savedStep = task?.entry.journey?.step;
  const separate = savedStep && (stepIndex < 0 ||
    !task.entry.portrait_match_explanation.replaceAll('**', '').includes(savedStep));
  if (separate) {
    stepIndex = cards.length;
    cards.push(<section key="saved-step" data-reply-title="Мой шаг" />);
  }
  const index = Math.min(page, cards.length - 1);
  useLayoutEffect(() => {
    if (root.current && direction) fitCard(root.current, false);
  }, [index, direction, savedStep]);

  const card = cards[index];
  if (!card) return null;
  const title = card.props['data-reply-title'];
  const priority = PriorityCard && task && title === 'Что можно дополнить' &&
    task.entry.portrait_match_explanation.includes('Что для тебя в этот момент было важнее всего?');
  const face = index === stepIndex ? 'step' : Object.hasOwn(faces, title) ? faces[title] : 'detail';
  const action = stepIndex >= 0 && <Suspense fallback={<div role="status">Открываю задание…</div>}>
    <ReplyStep {...task} showStep={separate}
      onOpen={index === stepIndex ? undefined : () => setPage({ index: stepIndex, direction: Math.sign(stepIndex - index) })} />
  </Suspense>;
  if (cards.length === 1) return <div className="reply-single"><h3>{title || 'Ответ дневника'}</h3>{card}{action}</div>;

  const move = step => {
    const next = index + step;
    if (next < 0 || next >= cards.length) return;
    setPage({ index: next, direction: step });
  };
  const swipe = event => {
    const start = touch.current;
    touch.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(end.clientY - start.clientY) * 1.6) return;
    move(dx < 0 ? 1 : -1);
  };

  return (
    <div ref={root} className="reply-game reply-stack" data-face={face} aria-label="Ответ дневника" role="region">
      <div className="reply-sheet"
        onTouchStart={event => { touch.current = event.touches.length === 1 && !event.target.closest('input') ? event.touches[0] : null; }}
        onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
        <div className="reply-progress" aria-hidden="true">
          {cards.map((item, i) => <span key={item.key} data-state={i === index ? 'now' : i < index ? 'read' : ''} />)}
        </div>
        <div aria-live="polite" aria-atomic="true" className="reply-copy" data-direction={direction}>
          <div key={index}>
            <div className="reply-caption">
              <span className="reply-art" aria-hidden="true" />
              <strong>{title || 'Ответ дневника'}</strong>
              <span>{index + 1} из {cards.length}</span>
            </div>
            {priority ? <Suspense fallback={<span role="status">Открываю приоритет…</span>}>
              <PriorityCard entry={task.entry} />
            </Suspense> : card}
          </div>
        </div>
        {action}
        <div className="reply-buttons">
          <button type="button" disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft size={16} /> Назад
          </button>
          <button type="button" className="reply-next" disabled={index === cards.length - 1} onClick={() => move(1)}>
            Дальше <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

const components = { article: ReplyCards };

export default function EntryGame({ entry, pending, scene, diary }) {
  const root = useRef(null);
  const wasPending = useRef(pending);
  const task = isTestSite && diary?.reflect && entry.version && Number.isFinite(entry.portrait_match_score) && entry.portrait_match_score >= 0 &&
    (entry.suggestion?.step || entry.journey?.step) ? { entry, diary } : null;
  useLayoutEffect(() => {
    if (wasPending.current && !pending) {
      const first = root.current.querySelector('.reply-stack, .reply-single');
      if (first) fitCard(first, true);
    }
    wasPending.current = pending;
  }, [pending]);

  return (
    <div ref={root} className="diary-reply entry-game">
      {pending ? Thinking ? <Suspense fallback={<p role="status">Думаю над ответом…</p>}>
        <Thinking />
      </Suspense> : <ReplyPause scene={scene} /> : <>
        <div className="comparison" role="status">
          <div className="comparison-value">
            <span>Насколько реакция для тебя типична</span><strong>{entry.portrait_match_score}%</strong>
          </div>
          <div className="comparison-bar" aria-hidden="true">
            <div style={{ width: entry.portrait_match_score + '%' }} />
          </div>
        </div>
        {entry.portrait_match_explanation && <StepContext.Provider value={task}>
          <ResultContent key={entry.portrait_match_explanation} content={entry.portrait_match_explanation} contents={false} compact
            variant="reply" foldReply="cards" components={components} />
        </StepContext.Provider>}
      </>}
    </div>
  );
}
