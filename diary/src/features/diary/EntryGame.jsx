import { Children, isValidElement, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '../../components/ClayIcon';
import ResultContent from '../../components/ResultContent';
import ReplyPause from './ReplyPause';
import { useGuide } from '../guide/context';
import { Mascot } from '../guide/GuideArt';
import { demoStep } from '../guide/mode';
import './entry-game.css';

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
  const guide = useGuide();
  const guided = guide && !guide.collapsed;
  const cards = Children.toArray(children).filter(isValidElement);
  const [{ index, direction }, setPage] = useState(() => ({
    index: [3, 5].includes(demoStep) ? Math.max(0, cards.findIndex(c => c.props['data-reply-title'] === 'Зеркало')) : 0,
    direction: 0,
  }));
  const root = useRef(null);
  const touch = useRef(null);

  useLayoutEffect(() => {
    if (root.current && direction) fitCard(root.current, false);
  }, [index, direction]);

  const card = cards[index];
  if (!card) return null;
  const title = card.props['data-reply-title'];
  const face = Object.hasOwn(faces, title) ? faces[title] : 'detail';
  if (cards.length === 1) return <div className="reply-single"><h3>{title || 'Ответ дневника'}</h3>{card}</div>;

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
        onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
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
            {guided && face === 'mirror' && <div className="guide-tip">
              <Mascot pose="mirror" />
              <p>{demoStep ? 'Здесь видно, что совпало с ответами Анны в тестах. Листай дальше или переходи к следующему шагу под записью.' : 'Что в этом описании похоже на тебя? Если я упустил важную деталь, нажми «Дополнить запись» под карточкой.'}</p>
            </div>}
          </div>
        </div>
        <div className="reply-buttons">
          <button type="button" disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft size={16} /> Назад
          </button>
          <button type="button" className="reply-next" disabled={index === cards.length - 1} onClick={() => move(1)}>
            {guided && cards[index + 1]?.props['data-reply-title'] === 'Зеркало' ? 'К «Зеркалу»' : 'Дальше'} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

const components = { article: ReplyCards };

export default function EntryGame({ entry, pending, scene }) {
  const root = useRef(null);
  const wasPending = useRef(pending);
  useLayoutEffect(() => {
    if (wasPending.current && !pending) {
      const first = root.current.querySelector('.reply-stack, .reply-single');
      if (first) fitCard(first, true);
    }
    wasPending.current = pending;
  }, [pending]);

  return (
    <div ref={root} className="diary-reply entry-game">
      {pending ? <ReplyPause scene={scene} /> : <>
        <div className="comparison" role="status">
          <div className="comparison-value">
            <span>Насколько реакция для тебя типична</span><strong>{entry.portrait_match_score}%</strong>
          </div>
          <div className="comparison-bar" aria-hidden="true">
            <div style={{ width: entry.portrait_match_score + '%' }} />
          </div>
        </div>
        {entry.portrait_match_explanation &&
          <ResultContent key={entry.portrait_match_explanation} content={entry.portrait_match_explanation} contents={false} compact
            variant="reply" foldReply="cards" components={components} />}
      </>}
    </div>
  );
}
