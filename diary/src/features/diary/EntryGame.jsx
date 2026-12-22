import { Children, createContext, isValidElement, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ArrowRight, ChevronLeft, Heart } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ResultContent from '../../components/ResultContent';
import { currentUser } from '../../utils/platform';
import { earlierRounds, readPlay, replyVersion, storePlay } from './replyGame';
import './entry-game.css';

const Play = createContext(null);
const question = 'Насколько твоя реакция совпадёт с результатами тестов?';

function Prediction({ guess, choose, question, title }) {
  const value = guess ?? 50;
  return (
    <div className="prediction">
      <div className="prediction-heading">
        <ClayText text={title} />
        <strong>{guess == null ? '?' : guess + '%'}</strong>
      </div>
      <p>{question}</p>
      <div className="prediction-slider" style={{ '--guess': value + '%' }}>
        <div className="prediction-track"><span className="prediction-pet" /></div>
        <input type="range" min="0" max="100" step="5" aria-label={question}
          aria-valuetext={value + '%'} value={value}
          onChange={event => choose(event.target.valueAsNumber)}
          onClick={event => choose(event.currentTarget.valueAsNumber)} />
      </div>
      <div className="prediction-labels">
        <span>0%</span><span>{guess == null ? 'Передвинь белку' : 'Можно изменить'}</span><span>100%</span>
      </div>
    </div>
  );
}

function EarlierRound({ entry, more, onNext, onBack }) {
  const [guess, setGuess] = useState(null);
  const [reveal, setReveal] = useState(false);
  return (
    <div className="earlier-round">
      <div className="prediction-quote">
        <strong>{format(parseISO(entry.date), 'd MMMM', { locale: ru })}</strong>
        <p>{[entry.event, entry.reaction].filter(Boolean).join(' ')}</p>
      </div>
      {reveal ? <Comparison score={entry.portrait_match_score} guess={guess} /> :
        <Prediction guess={guess} choose={setGuess} title="А помнишь?" question="Какой процент тогда показал дневник?" />}
      <div className="reply-game reply-buttons">
        <button type="button" className="reply-pick" onClick={onBack}>К прогнозу</button>
        {!reveal ? <button type="button" className="reply-next" disabled={guess == null} onClick={() => setReveal(true)}>
          Проверить
        </button> : more && <button type="button" className="reply-next" onClick={onNext}>Ещё случай</button>}
      </div>
    </div>
  );
}

function WaitingGame({ entry, history, guess, choose }) {
  const [round, setRound] = useState(null);
  const previous = earlierRounds(history, entry);
  const at = previous.findIndex(item => item.id === round);
  if (at >= 0) return <EarlierRound key={round} entry={previous[at]} more={at + 1 < previous.length}
    onNext={() => setRound(previous[at + 1].id)} onBack={() => setRound(null)} />;
  return (
    <>
      <Prediction guess={guess} choose={choose} title="Твой прогноз" question={question} />
      <div className="prediction-status">
        <p role="status">Ответ появится здесь. Можно вернуться позже.</p>
        {guess != null && previous.length > 0 &&
          <button type="button" onClick={() => setRound(previous[0].id)}>Вспомнить прошлые дни <ArrowRight size={14} /></button>}
      </div>
    </>
  );
}

function Comparison({ score, guess }) {
  const delta = Math.abs(score - guess);
  const reaction = !delta ? 'Точно!' : delta <= 10 ? 'Почти!' : '';
  return (
    <div className="comparison" role="status">
      <div className="comparison-value">
        <span>Насколько реакция для тебя типична</span><strong>{score}%</strong>
      </div>
      <div className="comparison-bar" aria-hidden="true">
        <div style={{ width: score + '%' }} />
        {guess != null && <span style={{ left: guess + '%' }} />}
      </div>
      {guess != null && <p><span className="prediction-pet" />{reaction} Твой прогноз {guess}%</p>}
    </div>
  );
}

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
  const card = root.querySelector('.reply-stack') ?? root;
  const rect = card.getBoundingClientRect();
  if (justArrived) {
    const start = root.closest('.entry-game').getBoundingClientRect().top;
    if (start < bounds.top - 10 || start > bottom - 50 || document.activeElement?.matches('textarea, [contenteditable]')) return;
  }
  const shift = Math.min(rect.top - top, Math.max(0, rect.bottom - bottom));
  if (shift) pane.scrollTop += shift;
}

function ReplyCards({ children }) {
  const { saved, update, stored, justArrived } = useContext(Play);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState('cards');
  const root = useRef(null);
  const touch = useRef(null);
  const changed = useRef(false);
  useLayoutEffect(() => {
    if (root.current && (changed.current || justArrived)) fitCard(root.current, !changed.current);
    changed.current = false;
  }, [index, view, justArrived]);
  const cards = Children.toArray(children).filter(isValidElement).map((body, id) => {
    const title = body.props['data-reply-title'];
    const face = Object.hasOwn(faces, title) ? faces[title] : 'detail';
    return { title: title || 'Ответ дневника', face, body, id };
  });
  const picked = cards.filter(part => saved.includes(part.id));
  const at = Math.min(index, cards.length - 1);
  const card = cards[at];
  if (!card) return null;
  if (cards.length === 1) return <div className="reply-single"><h3>{card.title}</h3>{card.body}</div>;
  const last = at === cards.length - 1;
  const kept = saved.includes(card.id);
  const change = (next, mode = 'cards') => {
    changed.current = true;
    setIndex(next);
    setView(mode);
  };
  const next = () => {
    if (!last) change(at + 1);
    else if (picked.length) change(at, 'saved');
    else change(0);
  };
  const toggle = id => {
    update({ saved: saved.includes(id) ? saved.filter(n => n !== id) : [...saved, id] });
    window.Telegram.WebApp.HapticFeedback?.selectionChanged?.();
    if (view === 'saved' && picked.length === 1) change(at);
  };
  const swipe = event => {
    const start = touch.current;
    touch.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(end.clientY - start.clientY) * 1.6) return;
    if (dx < 0) next();
    else if (at) change(at - 1);
  };

  return (
    <div ref={root} className="reply-game" aria-label="Ответ дневника" role="region">
      {view === 'cards' ? (
        <div className="reply-stack" data-face={card.face}>
          <div className="reply-sheet">
            <div className="reply-progress" aria-hidden="true">
              {cards.map(({ id }, i) => <span key={id} data-state={i === at ? 'now' : i < at ? 'read' : ''} />)}
            </div>
            <div aria-live="polite" aria-atomic="true" className="reply-copy"
              onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
              onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
              <div key={card.id}>
                <div className="reply-caption">
                  <span className="reply-art" aria-hidden="true" />
                  <strong>{card.title}</strong>
                  <span>{at + 1} из {cards.length}</span>
                </div>
                {card.body}
              </div>
            </div>
            <div className="reply-buttons">
              {at > 0 && <button type="button" aria-label="Предыдущая карточка" onClick={() => change(at - 1)}>
                <ChevronLeft size={17} />
              </button>}
              <button type="button" className="reply-pick" aria-pressed={kept} onClick={() => toggle(card.id)}>
                <Heart size={16} />{kept ? 'Взято' : 'Беру'}
              </button>
              <button type="button" className="reply-next" onClick={next}>
                {last ? (picked.length ? 'Находки' : 'Сначала') : 'Дальше'}<ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="reply-pages" aria-label={view === 'saved' ? 'Мои находки' : 'Ответ целиком'} role="region">
          <button type="button" className="reply-back" onClick={() => change(at)}><ChevronLeft size={15} /> К карточкам</button>
          {view === 'saved' && <ClayText as="h3" text="Мои находки" />}
          {(view === 'saved' ? picked : cards).map(({ id, body, title }) => (
            <div key={id}>
              <div className="reply-caption">
                <strong>{title}</strong>
                <button type="button" className="reply-pick" aria-label={'Взять с собой · ' + title}
                  aria-pressed={saved.includes(id)} onClick={() => toggle(id)}><Heart size={18} /></button>
              </div>
              {body}
            </div>
          ))}
        </div>
      )}
      <div className="reply-links">
        {view === 'cards' ? <button type="button" onClick={() => change(at, 'all')}>Ответ целиком</button>
          : <button type="button" onClick={() => change(at)}>К карточкам</button>}
        {picked.length > 0 && view !== 'saved' &&
          <button type="button" onClick={() => change(at, 'saved')}>Мои находки · {picked.length}</button>}
      </div>
      {picked.length > 0 && !stored && <span className="ui-muted" role="status">Выбор сохранится до закрытия страницы.</span>}
    </div>
  );
}

const components = { article: ReplyCards };

export default function EntryGame({ entry, history, pending }) {
  const owner = currentUser()?.id;
  const version = useMemo(() => replyVersion(entry.portrait_match_explanation), [entry.portrait_match_explanation]);
  const [play, setPlay] = useState(() => readPlay(owner, entry.id));
  const [stored, setStored] = useState(true);
  const [phase, setPhase] = useState(pending ? 'pending' : 'history');
  if (pending && phase !== 'pending') {
    setPhase('pending');
    setPlay({ guess: null, saved: [], version: null });
  }
  if (!pending && phase === 'pending') setPhase('fresh');
  if (!pending && play.version != null && play.version !== version) {
    setPlay({ guess: null, saved: [], version });
  }
  const update = patch => {
    const next = { ...play, ...patch, version: pending ? null : version };
    setPlay(next);
    setStored(storePlay(owner, entry.id, next));
  };

  return (
    <div className="diary-reply entry-game">
      {pending ? <WaitingGame entry={entry} history={history} guess={play.guess} choose={guess => update({ guess })} /> : <>
        <Comparison score={entry.portrait_match_score} guess={play.guess} />
        {entry.portrait_match_explanation && <Play.Provider value={{ saved: play.saved, update, stored, justArrived: phase === 'fresh' }}>
          <ResultContent key={version} content={entry.portrait_match_explanation} contents={false} compact
            variant="reply" foldReply="cards" components={components} />
        </Play.Provider>}
      </>}
    </div>
  );
}
