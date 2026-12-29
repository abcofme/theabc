import { useLayoutEffect, useRef, useState } from 'react';
import { Copy, Send, Shuffle } from 'lucide-react';
import Page from '../../../components/Page';
import { useProfile } from '../../../context/profile';
import { useAppNav } from '../../../navigation/appNav';
import { subjects, themes, totalQuestions } from '../../diary/picker';
import { readJourney, rememberMatch } from '../../path/journey';
import { concerns } from '../../path/observations';
import { depths, matchConversation, messageFor, pickConversation } from './conversationDeck';
import friends from '../../../assets/intro/topic-relationships.webp';
import care from '../../../assets/pairs/care.webp';
import everyday from '../../../assets/pairs/everyday.webp';
import friendship from '../../../assets/pairs/friendship.webp';
import future from '../../../assets/pairs/future.webp';
import memories from '../../../assets/pairs/memories.webp';
import './conversation.css';

const art = { care, everyday, friendship, future, memories };

function Card({ deck, depth, next, index, total, onPlay }) {
  const [notice, setNotice] = useState('');
  const text = messageFor(deck, depth);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Скопировано! Вставь вопрос в переписку.');
    } catch { setNotice('Выдели текст карточки и скопируй вручную.'); }
  };
  const share = async () => {
    try { await navigator.share({ text }); }
    catch (error) {
      if (error.name !== 'AbortError') setNotice('Не удалось поделиться. Скопируй вопрос.');
    }
  };
  return <>
    <article className="talk-card" aria-live="polite">
      <img src={art[deck.art]} alt="" width="96" height="96" />
      <small>{deck.matched ? 'По отчёту' : 'Тема'} · {index + 1} из {total}</small>
      <h3>{deck.title}</h3>
      <p>{text}</p>
    </article>
    {onPlay && <button type="button" className="ui-button ui-button--primary"
      onClick={() => onPlay({ topic: deck.art, depth })}>Ответить вдвоём</button>}
    <div className="talk-moves">
      {navigator.share && <button className="talk-key" onClick={share}><Send size={20} /> Отправить текст</button>}
      <button className="talk-key" aria-label="Скопировать для друга" onClick={copy}>
        <Copy size={20} />{!navigator.share && 'Скопировать'}
      </button>
      <button className="talk-key" aria-label="Другая карточка" onClick={next}><Shuffle size={21} /></button>
    </div>
    <p className="talk-note" role="status">{notice || 'Друг увидит только приглашение и вопрос.'}</p>
  </>;
}

// Одинаковые пять вопросов и подбор теста в дневнике и в карточках для двоих.
function Tune({ tests, journey, onPick, onClose }) {
  const { navigate } = useAppNav();
  const [unloaded, setUnloaded] = useState(false);
  const [draft, setDraft] = useState('');
  const [theme, setTheme] = useState(null);
  const [history, setHistory] = useState([]);
  const top = useRef(null);
  const { question, best, unclear } = theme ? matchConversation(theme, history, tests, draft, journey) : {};
  const answer = index => setHistory([...history, { question, index }]);
  const back = () => {
    if (history.length) setHistory(history.slice(0, -1));
    else if (theme) setTheme(null);
    else if (unloaded) setUnloaded(false);
    else onClose();
  };
  useLayoutEffect(() => {
    top.current.closest('.overflow-y-auto').scrollTop = 0;
  }, [history, theme, unloaded]);

  return <Page title="О чём поговорим?" onBack={back}>
    <div className="talk-game talk-tune" ref={top}>
      <img src={friends} alt="" width="100" height="90" />
      {!unloaded ? <>
        <label>
          Что хочется выговорить?
          <textarea rows={4} maxLength={1000} placeholder="Есть одна мысль…" value={draft} onChange={e => setDraft(e.target.value)} />
        </label>
        <p className="talk-note">Черновик поможет подобрать тему. Его видишь только ты.</p>
        <button className="talk-key" onClick={() => setUnloaded(true)}>Выбрать тему</button>
      </> : !theme ? <>
        <h3>О чём думаешь сейчас?</h3>
        <p className="talk-note">Пять вопросов до подсказки</p>
        {themes.map(t => <button key={t.name} className="talk-key" onClick={() => setTheme(t)}>{t.name}</button>)}
      </> : question ? <>
        <p className="talk-note">{theme.name} · Вопрос {history.length + 1} из {totalQuestions}</p>
        <h3 aria-live="polite">{question.title}</h3>
        {question.options.map(({ label }, index) => <button key={label} className="talk-key"
          onClick={() => answer(index)}>{label}</button>)}
        <button className="ui-button ui-button--quiet" onClick={() => answer(-1)}>Пока не знаю</button>
      </> : best ? <>
        <p className="talk-note">{unclear ? 'Один из подходящих тестов' : 'Тебе подойдёт тест'}</p>
        <h3>{subjects[best.id][0]}</h3>
        <p>{best.test.passed ? best.test.result_text : subjects[best.id][1]}</p>
        <button className="talk-key" onClick={() => onPick({
          topic: theme.name, testId: best.id, goal: subjects[best.id][1], draft,
        })}>{best.test.passed ? 'Подобрать по результату' : 'Подобрать по теме'}</button>
        {!best.test.passed && <button className="talk-key" onClick={() => {
          rememberMatch(theme.name, best.id, subjects[best.id][1]);
          navigate({ tab: 'tests', testId: best.id, resume: true });
        }}>Пройти тест</button>}
      </> : <button className="talk-key" onClick={() => onPick({ topic: theme.name, draft })}>Подобрать по теме</button>}
    </div>
  </Page>;
}

function Deck({ content, onClose, initialDepth, onPlay }) {
  const { profile } = useProfile();
  const [journey, setJourney] = useState(() => readJourney());
  const [tuning, setTuning] = useState(false);
  const [depth, setDepth] = useState(initialDepth);
  const [index, setIndex] = useState(0);
  const top = useRef(null);
  const tests = profile.categories.flatMap(c => c.tests);
  const completed = tests.filter(test => test.passed && subjects[test.id]);
  const { ranked, result, suggested } = pickConversation({ journey, tests, compatibility: content });
  const selected = ranked[index];
  const focus = subjects[journey.testId]?.[0] || themes.find(t => t.name === journey.topic)?.name;
  return <Page title="Идеи для разговора" onBack={onClose}>
    <div className="talk-game" ref={top}>
      <h2>О чём поговорим?</h2>
      <Depths active={depth} choose={setDepth} />
      <Card key={depth + '-' + index} deck={selected} depth={depth} onPlay={onPlay}
        next={() => setIndex((index + 1) % ranked.length)} index={index} total={ranked.length} />
      {completed.length > (result ? 1 : 0) && <label className="talk-result">Учесть результат теста
        <select value={result?.id || ''} onChange={event => {
          const testId = Number(event.target.value);
          setJourney({ ...journey, testId, topic:themes.find(theme => theme.ids.includes(testId))?.name, goal:'' });
          setIndex(0);
          top.current.closest('.overflow-y-auto').scrollTop = 0;
        }}>
          {!result && <option value="" disabled>Выбрать тест</option>}
          {completed.map(test => <option key={test.id} value={test.id}>{subjects[test.id][0]}</option>)}
        </select>
      </label>}
      <details className="talk-why">
        <summary>Как подобраны темы</summary>
        <p>Для начала попробуйте «{depths[suggested]}». Глубину можно менять для каждого вопроса.</p>
        {content && <p>{ranked[0].matched
          ? 'В вашем отчёте есть подсказки для темы «' + ranked[0].title + '».'
          : 'Общих тем в отчёте не нашлось. Можно выбрать свою.'}</p>}
        {concerns[journey.concern] && <p>Тема разгрузки — «{concerns[journey.concern]}».</p>}
        {focus && <p>Сейчас в фокусе «{focus}».</p>}
        {result && <p>Учтён результат теста «{subjects[result.id]?.[0] || result.name}».</p>}
        {!focus && !result && !content && !concerns[journey.concern] && <p>Начнём с общих вопросов. Можно подобрать тему под свою ситуацию.</p>}
      </details>
      <button className="talk-key" onClick={() => setTuning(true)}>Подобрать тему</button>
      {tuning && <Tune tests={tests} journey={journey} onClose={() => setTuning(false)} onPick={pick => {
        setJourney({ ...journey, ...pick }); setIndex(0); setTuning(false);
        top.current.closest('.overflow-y-auto').scrollTop = 0;
      }} />}
    </div>
  </Page>;
}

function Depths({ active, choose }) {
  return <div className="talk-depths" role="group" aria-label="Глубина разговора">
    {depths.map((label, i) => <button key={label} type="button" className="talk-key"
      aria-pressed={active === undefined ? undefined : active === i} onClick={() => choose(i)}>{label}</button>)}
  </div>;
}

export default function Conversation({ content, onPlay }) {
  const [turn, setTurn] = useState(null);
  const { profile } = useProfile();
  const { result, suggested } = pickConversation({
    journey:readJourney(), tests:profile.categories.flatMap(category => category.tests), compatibility: content,
  });
  const play = onPlay && (card => { setTurn(null); onPlay(card); });
  return <section className="talk-launch">
    <div>
      <img src={friends} alt="" width="84" height="74" />
      <div>
        <h3>Карточки для двоих</h3>
        <small>{content ? 'По совместимости' : result ? 'По тесту «' + (subjects[result.id]?.[0] || result.name) + '»' : 'Можно без портретов'}</small>
        <small>Попробуйте «{depths[suggested]}»</small>
      </div>
    </div>
    <Depths choose={depth => setTurn({ initialDepth: depth })} />
    {turn && <Deck content={content} {...turn} onPlay={play} onClose={() => setTurn(null)} />}
  </section>;
}
