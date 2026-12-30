import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, UserPlus } from 'lucide-react';
import Modal from '../../../components/Modal';
import Page from '../../../components/Page';
import Spinner from '../../../components/Spinner';
import { api } from '../../../utils/api';
import { deckFor, depths } from './conversationDeck';
import { friendName } from './friends';
import { comparison, priorities } from './talkHelpers';
import { invitationsPath, roles } from './selection';
import './conversation.css';

const path = person => invitationsPath + '/talks/' + person.friendship_id;
const submit = (person, { topic, depth }, action, fields) =>
  api(path(person), { method: 'POST', body: { topic, depth, action, ...fields } });

function status(card) {
  if (card.opened) return 'Ваши ответы';
  if (card.state === 'passed') return 'Пропущено';
  if (!card.sent && card.state === 'offered') return 'Новый вопрос';
  return card.answered ? 'Ждём ответ' : 'Твой ход';
}

export function Inbox({ friends, partner, onOpen }) {
  const entries = friends.flatMap(person => (person.talks || []).filter(card => deckFor(card) &&
    (person.id === partner?.id || !partner || (!card.sent && !card.answered && card.state !== 'passed')))
    .map(card => ({ person, card })));
  const rank = ({ card }) => card.state === 'passed' ? 3 : card.opened ? 2 : card.answered ? 1 : 0;
  if (!entries.length) return null;
  const buttons = entries.sort((a, b) => rank(a) - rank(b)).map(({ person, card }) =>
    <button className="pair-call" type="button" key={[person.id, card.topic, card.depth].join('/')}
      onClick={() => onOpen(person, { topic: card.topic, depth: card.depth })}>
      <span><b>{friendName(person)} · {status(card)}</b><br/>{deckFor(card).title} · {depths[card.depth]}</span>
      <ArrowRight size={18} />
    </button>);
  return <section className="talk-inbox">
    {buttons[0]}
    {buttons.length > 1 && <details><summary>Ещё вопросов · {buttons.length - 1}</summary>{buttons.slice(1)}</details>}
  </section>;
}

export function Offer({ card, person, friends, onInvite, onClose, onJoin }) {
  const [role, choose] = useState('friend');
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  async function send(friend) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      await submit(friend, card, 'offer');
      await onJoin(friend.id, card);
    } catch (e) {
      fail(e.status === 404 ? 'Этот разговор уже недоступен.' : 'Не получилось отправить вопрос. Попробуй ещё раз.');
    } finally { setBusy(false); }
  }
  return <Modal title={person ? friendName(person) : 'С кем сыграем?'} onClose={onClose}>
    <div className="pair-setup">
      <b>{deckFor(card).questions[card.depth]}</b>
      <small>Глубина «{depths[card.depth]}». Личные записи останутся у тебя.</small>
      {error && <p role="alert">{error}</p>}
      {(person ? [person] : friends).map(friend => <button type="button" className="ui-button ui-button--primary"
        disabled={busy} key={friend.id} onClick={() => send(friend)}>
        {person ? 'Предложить вопрос' : friendName(friend)} <ArrowRight size={18}/>
      </button>)}
      {!person && <>
        <div className="pair-roles" role="group" aria-label="Формат приглашения">
          {Object.entries(roles).map(([id, title]) => <button type="button" key={id}
            className="clay-raised-sm" aria-pressed={role === id} onClick={() => choose(id)}>{title}</button>)}
        </div>
        <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={() => onInvite(role, card)}>
          <UserPlus size={19}/> Пригласить по ссылке
        </button>
      </>}
    </div>
  </Modal>;
}

function Answer({ name, text, focus }) {
  return <article className="talk-response">
    <strong>{name} · {priorities[focus]}</strong>
    <p>{text}</p>
  </article>;
}

export default function SharedTalk({ person, card, onClose }) {
  const [item, setItem] = useState();
  const [answer, setAnswer] = useState('');
  const [focus, setFocus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const running = useRef(null);
  const refresh = useCallback(async (action, fields) => {
    // Ответ человека имеет приоритет. Запоздалый опрос не откатывает его.
    if (running.current && (!action || running.current.action)) return;
    const request = { action };
    running.current = request;
    if (action) setBusy(true);
    try {
      const list = await (action ? submit(person, card, action, fields) : api(path(person)));
      if (running.current !== request) return;
      const entry = list.find(c => c.topic === card.topic && c.depth === card.depth);
      setItem(entry);
      fail(entry ? '' : 'Карточка недоступна.');
    } catch (e) {
      if (running.current !== request) return;
      if (e.status === 404) setItem(null);
      fail(e.status === 404 ? 'Разговор недоступен.' : e.status === 409 ? e.message : 'Не удалось обновить ответы. Попробуй ещё раз.');
    } finally {
      if (running.current === request) {
        running.current = null;
        setBusy(false);
      }
    }
  }, [person, card]);

  const finished = item?.opened || (item?.state === 'passed' && !item.sent);
  useEffect(() => {
    if (finished) return;
    const poll = () => { if (!document.hidden) refresh(); };
    const first = setTimeout(poll, 0);
    const timer = setInterval(poll, 5000);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [refresh, finished]);

  const deck = deckFor(card);
  const name = friendName(person);
  return <Page title="Вопрос для двоих" onBack={onClose}>
    <div className="talk-game talk-tune">
      <article className="talk-card">
        <small>Ты и {name} · {depths[card.depth]}</small>
        <h3>{deck.title}</h3>
        <p>{deck.questions[card.depth]}</p>
      </article>
      {error && <p role="alert">{error}</p>}
      {!item ? !error && <Spinner /> :
        item.state === 'passed' || (!item.sent && item.state === 'offered') ? <>
          {item.state === 'passed' && <p>Вопрос пропущен. Можно выбрать другую карточку.</p>}
          {!item.sent && <>
            <p className="talk-note">Вы увидите ответы и отметки, только когда ответите оба.</p>
            <button type="button" className="ui-button ui-button--primary" disabled={busy}
              onClick={() => refresh('accept')}>Принять вопрос</button>
            {item.state === 'offered' && <button type="button" className="talk-key" disabled={busy}
              onClick={() => refresh('pass')}>Пропустить</button>}
          </>}
        </> : item.answered ? <>
          <Answer name="Ты" text={item.mine} focus={item.mine_focus}/>
          {item.opened ? <>
            <Answer name={name} text={item.other} focus={item.other_focus}/>
            <div className="talk-comparison"><strong>Ваши ответы</strong><p>{comparison(item)}</p></div>
          </> : <p role="status">{item.state === 'offered' ? 'Ждём согласия на вопрос.' : 'Ждём второй ответ.'} Твой ответ пока видишь только ты.</p>}
        </> : <form className="ui-stack" onSubmit={e => {
          e.preventDefault();
          if (focus && answer.trim()) refresh('answer', { answer: answer.trim(), focus });
        }}>
          <textarea aria-label="Твой ответ" placeholder="Твой ответ…" rows={3} value={answer} maxLength={1000}
            onChange={e => setAnswer(e.target.value)} />
          <fieldset>
            <legend>Что для тебя здесь важнее всего?</legend>
            <div className="talk-priorities">
              {Object.entries(priorities).map(([id, label]) => <button type="button" key={id} className="talk-key"
                aria-pressed={id === focus} onClick={() => setFocus(id)}>{label}</button>)}
            </div>
          </fieldset>
          <p className="talk-note">Ответ и отметка откроются другому, когда ответите оба. Изменить их уже не получится.</p>
          <button type="submit" className="ui-button ui-button--primary" disabled={busy || !focus || !answer.trim()}>Ответить</button>
        </form>}
      <button type="button" className="ui-button ui-button--quiet" onClick={onClose}>К карточкам</button>
    </div>
  </Page>;
}
