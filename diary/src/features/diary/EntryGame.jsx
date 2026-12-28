import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '../../components/ClayIcon';
import ResultContent from '../../components/ResultContent';
import ReplyPause from './ReplyPause';
import { useGuide } from '../guide/context';
import { Mascot } from '../guide/GuideArt';
import { isDemo } from '../guide/mode';
import { reflections } from '../guide/reflection';
import { api } from '../../utils/api';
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

function MirrorQuestion({ guide, onChoose }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const choose = async choice => {
    if (saving) return;
    setSaving(true);
    const id = guide.route.lastId;
    try {
      await api(`/api/diary/${id}/reflection`, { method: 'POST', body: { choice } });
      onChoose(choice);
      guide.reviewed(id);
    } catch {
      setError(true);
      setSaving(false);
    }
  };
  return <div className="guide-reflection" role="group" aria-label="Твоя реакция">
    <div className="guide-tip"><Mascot pose="mirror" />
      <strong>А в этой ситуации всё было так же?</strong>
    </div>
    {reflections.map(choice => <button key={choice} type="button" className="ui-button ui-button--secondary"
      disabled={saving} onClick={() => choose(choice)}>{choice}</button>)}
    {error && <p role="alert">Не удалось сохранить отметку. Попробуй ещё раз.</p>}
  </div>;
}

function ReplyCards({ children }) {
  const guide = useGuide();
  const [choice, setChoice] = useState(null);
  const allCards = Children.toArray(children).filter(isValidElement);
  const [{ index, direction }, setPage] = useState({ index: 0, direction: 0 });
  const reviewing = guide?.route.kind === 'review';
  const mirror = allCards.findIndex(c => /^зеркало$/iu.test(c.props['data-reply-title']?.trim()));
  const guidedReply = !!guide && mirror >= 0;
  const cards = guidedReply ? allCards.slice(0, mirror + 1) : allCards;
  const atMirror = guidedReply && index === mirror;
  // Срабатывает и при свайпе. В старом ответе весь текст «Зеркала» может быть на первой карточке.
  useEffect(() => {
    if (reviewing && (mirror < 0 || (index === mirror && !isDemo))) guide.reviewed(guide.route.lastId);
  }, [reviewing, mirror, index, guide]);

  const root = useRef(null);
  const touch = useRef(null);

  useLayoutEffect(() => {
    if (!root.current) return;
    if (atMirror) {
      // Показываем «Зеркало» вместе с появившейся под ним кнопкой следующего шага.
      root.current.scrollIntoView({ block: 'start' });
    } else if (direction) fitCard(root.current, false);
  }, [index, direction, atMirror, reviewing]);

  const card = cards[index];
  if (!card) return null;
  const title = card.props['data-reply-title'];
  const face = Object.hasOwn(faces, title) ? faces[title] : 'detail';
  if (cards.length === 1 && !atMirror) return <div className="reply-single"><h3>{title || 'Ответ дневника'}</h3>{card}</div>;

  const move = step => {
    const next = index + step;
    if (atMirror || next < 0 || next >= cards.length) return;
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
            {reviewing && index < mirror && <div className="guide-tip">
              <Mascot pose="mirror" />
              <p>{isDemo ? 'Открой «Зеркало» и отметь, что совпало.' : 'Открой «Зеркало», чтобы увидеть связь с тестами и перейти к следующему шагу.'}</p>
            </div>}
          </div>
        </div>
        {isDemo && atMirror && reviewing && <MirrorQuestion guide={guide} onChoose={setChoice} />}
        {atMirror && choice && <p className="ui-secondary" role="status">Твоя отметка — «{choice}».</p>}
        {!atMirror && <div className="reply-buttons">
          <button type="button" disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft size={16} /> Назад
          </button>
          <button type="button" className="reply-next" disabled={index === cards.length - 1} onClick={() => move(1)}>
            {guide && index + 1 === mirror ? 'К «Зеркалу»' : 'Дальше'} <ArrowRight size={16} />
          </button>
        </div>}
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
        {entry.portrait_match_score != null && <div className="comparison" role="status">
          <div className="comparison-value">
            <span>Насколько реакция для тебя типична</span><strong>{entry.portrait_match_score}%</strong>
          </div>
          <div className="comparison-bar" aria-hidden="true">
            <div style={{ width: entry.portrait_match_score + '%' }} />
          </div>
        </div>}
        {entry.portrait_match_explanation &&
          <ResultContent key={entry.portrait_match_explanation} content={entry.portrait_match_explanation} contents={false} compact
            variant="reply" foldReply="cards" components={components} />}
      </>}
    </div>
  );
}
