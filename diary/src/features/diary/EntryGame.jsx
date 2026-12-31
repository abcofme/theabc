import { Children, createContext, isValidElement, lazy, Suspense, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp } from '../../components/ClayIcon';
import { replyPreview } from '../../components/resultFormatting';
import ResultContent from '../../components/ResultContent';
import AddToEntry from './EntryAddition';
import './entry-game.css';

const ReplyStep = lazy(() => import('./ReplyStep'));
const ReplyPriority = lazy(() => import('../quest/Record.jsx'));
const Thinking = lazy(() => import('./DialogTurns').then(m => ({ default: m.Thinking })));
// Смена версии записи после отметки не должна сбрасывать открытую карточку Markdown.
const ReplyContext = createContext(null);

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
  const { task, entry, concern } = useContext(ReplyContext);
  const root = useRef(null);
  const touch = useRef(null);

  const cards = Children.toArray(children).filter(isValidElement);
  // В некоторых ответах рекомендации пройти ещё тесты идут перед «Зеркалом».
  // Сначала показываем личный вывод, вводная часть доступна последней.
  if (cards.length > 1 && !cards[0].props['data-reply-title']
      && /^зеркало:?$/iu.test(cards[1].props['data-reply-title']?.trim())) {
    cards.push(cards.shift());
  }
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
  if (!card) return <AddToEntry entry={entry} />;
  const title = card.props['data-reply-title'];
  // Приоритет принадлежит всему ответу, включая ответы без задания и без заголовков.
  const tools = <>
    <AddToEntry entry={entry} />
    <Suspense fallback={null}>
      <ReplyPriority entry={entry} concern={concern} />
    </Suspense>
  </>;
  const face = index === stepIndex ? 'step' : Object.hasOwn(faces, title) ? faces[title] : 'detail';
  const action = stepIndex >= 0 && <Suspense fallback={<div role="status">Открываю задание…</div>}>
    <ReplyStep {...task} showStep={separate}
      onOpen={index === stepIndex ? undefined : () => setPage({ index: stepIndex, direction: Math.sign(stepIndex - index) })} />
  </Suspense>;
  if (cards.length === 1) return <div className="reply-single"><h3>{title || 'Ответ дневника'}</h3>{card}{tools}{action}</div>;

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
            {card}
          </div>
        </div>
        {tools}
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

function BriefReply({ node, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const preview = replyPreview(node);
  if (!preview) return <section>{children}</section>;
  return <section className="reply-brief">
    <div id={id}>{open ? children : <p>{preview}</p>}</div>
    <button type="button" className="reply-more" aria-expanded={open} aria-controls={id}
      onClick={event => {
        const panel = event.currentTarget.closest('.reply-stack, .reply-single');
        setOpen(!open);
        // После чтения длинного ответа возвращаемся к той же карточке.
        if (open) requestAnimationFrame(() => { if (panel?.isConnected) fitCard(panel, false); });
      }}>
      {open ? <>Свернуть <ChevronUp size={16} /></> : <>Подробнее <ChevronDown size={16} /></>}
    </button>
  </section>;
}

const components = { article: ReplyCards, section: BriefReply };

export default function EntryGame({ entry, pending, diary, concern }) {
  const root = useRef(null);
  const wasPending = useRef(pending);
  const task = diary?.guideEntryId !== entry.id && diary?.reflect && entry.version && Number.isFinite(entry.portrait_match_score) && entry.portrait_match_score >= 0 &&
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
      {(pending || !entry.portrait_match_explanation) && <AddToEntry entry={entry} />}
      {pending ? <Suspense fallback={<p role="status">Думаю над ответом…</p>}>
        <Thinking />
      </Suspense> : <>
        {entry.portrait_match_explanation && <ReplyContext.Provider value={{ task, entry, concern }}>
          <ResultContent key={entry.portrait_match_explanation} content={entry.portrait_match_explanation} contents={false} compact
            variant="reply" foldReply="brief" components={components} />
        </ReplyContext.Provider>}
      </>}
    </div>
  );
}
