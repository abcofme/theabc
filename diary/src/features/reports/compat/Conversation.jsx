import { useLayoutEffect, useRef, useState } from 'react';
import { Copy, Send, Shuffle } from 'lucide-react';
import Page from '../../../components/Page';
import { useProfile } from '../../../context/profile';
import { useAppNav } from '../../../navigation/appNav';
import { matchTests, subjects, themes, totalQuestions } from '../../diary/picker';
import { readJourney, rememberMatch } from '../../path/journey';
import { concerns } from '../../path/observations';
import { depths, messageFor, pickConversation } from './conversationDeck';
import friends from '../../../assets/intro/topic-relationships.webp';
import care from '../../../assets/pairs/care.webp';
import everyday from '../../../assets/pairs/everyday.webp';
import friendship from '../../../assets/pairs/friendship.webp';
import future from '../../../assets/pairs/future.webp';
import memories from '../../../assets/pairs/memories.webp';
import './conversation.css';

const art = { care, everyday, friendship, future, memories };
const sample = 'Ане хочется, чтобы её сначала выслушали. Вера часто начинает с совета. Им помогает короткий вопрос о том, какая поддержка нужна именно сейчас.';
const sampleTests = [{ id: 11, passed: true, result_text: 'Сначала выслушать, потом предложить решение' }];

function Card({ deck, depth, next, index, total }) {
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
    <div className="talk-moves">
      {navigator.share && <button className="talk-key" onClick={share}><Send size={20} /> Поделиться</button>}
      <button className="talk-key" aria-label="Скопировать для друга" onClick={copy}>
        <Copy size={20} />{!navigator.share && 'Скопировать'}
      </button>
      <button className="talk-key" aria-label="Другая карточка" onClick={next}><Shuffle size={21} /></button>
    </div>
    <p className="talk-note" role="status">{notice || 'Друг увидит только приглашение и вопрос.'}</p>
  </>;
}

// Одинаковые пять вопросов и подбор теста в дневнике и в карточках для двоих.
function Tune({ tests, onPick, onClose }) {
  const { navigate } = useAppNav();
  const [unloaded, setUnloaded] = useState(false);
  const [theme, setTheme] = useState(null);
  const [history, setHistory] = useState([]);
  const top = useRef(null);
  const { question, ranked, unclear } = theme ? matchTests(theme, history, tests) : {};
  const best = ranked?.[0];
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
          <textarea rows={4} maxLength={1000} placeholder="Есть одна мысль…" />
        </label>
        <p className="talk-note">Черновик исчезнет на следующем шаге.</p>
        <button className="talk-key" onClick={() => setUnloaded(true)}>Выбрать тему</button>
      </> : !theme ? <>
        <h3>О чём думаешь сейчас?</h3>
        <p className="talk-note">Пять вопросов до подсказки</p>
        {themes.map(t => <button key={t.name} className="talk-key" onClick={() => setTheme(t)}>{t.name}</button>)}
      </> : question ? <>
        <p className="talk-note">{theme.name} · Вопрос {history.length + 1} из {totalQuestions}</p>
        <h3 aria-live="polite">{question.title}</h3>
        {question.options.map(({ label }, index) => <button key={label} className="talk-key"
          onClick={() => setHistory([...history, { question, index }])}>{label}</button>)}
      </> : best ? <>
        <p className="talk-note">{unclear ? 'Один из подходящих тестов' : 'Тебе подойдёт тест'}</p>
        <h3>{subjects[best.id][0]}</h3>
        <p>{best.test.passed ? best.test.result_text : subjects[best.id][1]}</p>
        <button className="talk-key" onClick={() => onPick({
          topic: theme.name, testId: best.id, goal: best.reasons[0],
        })}>{best.test.passed ? 'Подобрать по результату' : 'Подобрать по теме'}</button>
        {!best.test.passed && <button className="talk-key" onClick={() => {
          rememberMatch(theme.name, best.id, best.reasons[0]);
          navigate({ tab: 'tests', testId: best.id, resume: true });
        }}>Пройти тест</button>}
      </> : <button className="talk-key" onClick={() => onPick({ topic: theme.name })}>Подобрать по теме</button>}
    </div>
  </Page>;
}

function Deck({ content, onClose, example, demo, initialDepth }) {
  const { profile } = useProfile();
  const [journey, setJourney] = useState(() => demo || example ? {} : readJourney());
  const [tuning, setTuning] = useState(false);
  const [depth, setDepth] = useState(initialDepth);
  const [index, setIndex] = useState(0);
  const top = useRef(null);
  const tests = demo ? [] : example ? sampleTests : profile.categories.flatMap(c => c.tests);
  const completed = tests.filter(test => test.passed && subjects[test.id]);
  const { ranked, result } = pickConversation({ journey, tests, compatibility: example ? sample : content });
  const selected = ranked[index];
  const focus = subjects[journey.testId]?.[0] || themes.find(t => t.name === journey.topic)?.name;
  return <Page title={example ? 'Аня и Вера' : 'Идеи для разговора'} onBack={onClose}>
    <div className="talk-game" ref={top}>
      <h2>{example ? 'Аня и Вера' : demo ? 'Пример с Аней' : 'О чём поговорим?'}</h2>
      {example && <p>{sample}</p>}
      <Depths active={depth} choose={setDepth} />
      <Card key={depth + '-' + index} deck={selected} depth={depth}
        next={() => setIndex((index + 1) % ranked.length)} index={index} total={ranked.length} />
      {!example && !demo && <>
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
          {content && <p>{ranked[0].matched
            ? 'В вашем отчёте есть подсказки для темы «' + ranked[0].title + '».'
            : 'Общих тем в отчёте не нашлось. Можно выбрать свою.'}</p>}
          {concerns[journey.concern] && <p>Тема разгрузки — «{concerns[journey.concern]}».</p>}
          {focus && <p>Сейчас в фокусе «{focus}».</p>}
          {result && <p>Учтён результат теста «{subjects[result.id]?.[0] || result.name}».</p>}
          {!focus && !result && !content && !concerns[journey.concern] && <p>Начнём с общих вопросов. Можно подобрать тему под свою ситуацию.</p>}
        </details>
        <button className="talk-key" onClick={() => setTuning(true)}>Подобрать тему</button>
        {tuning && <Tune tests={tests} onClose={() => setTuning(false)} onPick={pick => {
          setJourney({ ...journey, ...pick }); setDepth(0); setIndex(0); setTuning(false);
          top.current.closest('.overflow-y-auto').scrollTop = 0;
        }} />}
      </>}
    </div>
  </Page>;
}

function Depths({ active, choose }) {
  return <div className="talk-depths" role="group" aria-label="Глубина разговора">
    {depths.map((label, i) => <button key={label} type="button" className="talk-key"
      aria-pressed={active === undefined ? undefined : active === i} onClick={() => choose(i)}>{label}</button>)}
  </div>;
}

export default function Conversation({ content, showExample, demo = false }) {
  const [turn, setTurn] = useState(null);
  const { profile } = useProfile();
  const result = showExample && pickConversation({
    journey:readJourney(), tests:profile.categories.flatMap(category => category.tests),
  }).result;
  return <section className="talk-launch">
    <div>
      <img src={friends} alt="" width="84" height="74" />
      <div>
        <h3>{content || result ? 'Выбери глубину разговора' : 'Идеи для разговора'}</h3>
        {result && <small>По тесту «{subjects[result.id]?.[0] || result.name}»</small>}
      </div>
    </div>
    {content || result
      ? <Depths choose={depth => setTurn({ initialDepth: depth })} />
      : <button className="talk-key" onClick={() => setTurn({ initialDepth: 0 })}>Подобрать вопрос</button>}
    {showExample && <button className="talk-example" onClick={() => setTurn({ example: true, initialDepth: 0 })}>Пример Ани и Веры</button>}
    {turn && <Deck content={content} demo={demo} {...turn} onClose={() => setTurn(null)} />}
  </section>;
}
