import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Copy, RefreshCw, Send } from '../../../components/ClayIcon';
import ClayText from '../../../components/ClayText';
import Page from '../../../components/Page';
import { useProfile } from '../../../context/profile';
import { useAppNav } from '../../../navigation/appNav';
import { matchTests, subjects, themes, totalQuestions } from '../../diary/picker';
import { readJourney, rememberMatch } from '../../path/journey';
import { concerns } from '../../path/observations';
import { depths, messageFor, pickConversation } from './conversationDeck';
import friends from '../../../assets/intro/topic-relationships.webp';
import './friends-lab.css';

const sample = 'Ане хочется, чтобы её сначала выслушали. Вера часто начинает с совета. Им помогает короткий вопрос о том, какая поддержка нужна именно сейчас.';
const sampleTests = [{ id: 11, passed: true, result_text: 'Сначала выслушать, потом предложить решение' }];

function Card({ deck, depth }) {
  const [notice, setNotice] = useState('');
  const text = messageFor(deck, depth);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Карточка скопирована. Вставь её в переписку с другом.');
    } catch { setNotice('Выдели текст карточки выше и скопируй его вручную.'); }
  };
  const share = async () => {
    try { await navigator.share({ text }); }
    catch (error) {
      if (error.name !== 'AbortError') setNotice('Не удалось открыть список приложений. Можно скопировать карточку.');
    }
  };
  return <div className="friends-stack">
    <article className="friends-postcard" aria-live="polite">
      <strong>{deck.title}</strong>
      <p>{text}</p>
    </article>
    {navigator.share && <button className="ui-button ui-button--primary" onClick={share}>
      <Send size={18} /> Поделиться с другом
    </button>}
    <button className={navigator.share ? 'ui-button ui-button--secondary' : 'ui-button ui-button--primary'} onClick={copy}>
      <Copy size={18} /> Скопировать для друга
    </button>
    <p className="ui-secondary" role="status">{notice || 'В сообщение войдут только приглашение и вопрос. Записи и результаты тестов останутся у тебя.'}</p>
  </div>;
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
    <div className="friends-stack" ref={top}>
      {!unloaded ? <>
        <label className="friends-stack ui-card">
          <strong>Что сейчас хочется выговорить?</strong>
          <textarea className="ui-input" rows={4} maxLength={1000} placeholder="Есть одна мысль…" />
          <span className="ui-secondary">Это черновик для себя. Он исчезнет при переходе к выбору темы.</span>
        </label>
        <button className="ui-button ui-button--primary" onClick={() => setUnloaded(true)}>Выбрать тему</button>
      </> : !theme ? <>
        <p>О чём думаешь сейчас? Пять коротких вопросов помогут подобрать тест и тему разговора.</p>
        {themes.map(t => <button key={t.name} className="ui-button ui-button--secondary" onClick={() => setTheme(t)}>{t.name}</button>)}
      </> : question ? <>
        <p className="ui-secondary">{theme.name} · Вопрос {history.length + 1} из {totalQuestions}</p>
        <h3 className="ui-card text-lg font-bold" aria-live="polite">{question.title}</h3>
        {question.options.map(({ label }, index) => <button key={label} className="ui-button ui-button--secondary"
          onClick={() => setHistory([...history, { question, index }])}>{label}</button>)}
      </> : best ? <>
        <div className="ui-card friends-stack">
          <p className="ui-secondary">{unclear ? 'Один из подходящих тестов' : 'По твоим ответам подойдёт тест'}</p>
          <ClayText as="h3" text={subjects[best.id][0]} />
          <p>{subjects[best.id][1]}</p>
          {best.test.passed && <p className="ui-secondary">Твой результат · {best.test.result_text}</p>}
        </div>
        <button className="ui-button ui-button--primary" onClick={() => onPick({
          topic: theme.name, testId: best.id, goal: best.reasons[0],
        })}>{best.test.passed ? 'Подобрать по результату' : 'Подобрать по теме'}</button>
        {!best.test.passed && <button className="ui-button ui-button--secondary" onClick={() => {
          rememberMatch(theme.name, best.id, best.reasons[0]);
          navigate({ tab: 'tests', testId: best.id, resume: true });
        }}>Пройти тест</button>}
      </> : <button className="ui-button ui-button--secondary" onClick={() => onPick({ topic: theme.name })}>Подобрать по теме</button>}
    </div>
  </Page>;
}

function Deck({ content, onClose, example }) {
  const { profile } = useProfile();
  const [journey, setJourney] = useState(() => readJourney() ?? {});
  const [tuning, setTuning] = useState(false);
  const [depth, setDepth] = useState(0);
  const [index, setIndex] = useState(0);
  const top = useRef(null);
  const tests = profile.categories.flatMap(c => c.tests);
  const { ranked, result } = pickConversation(example
    ? { tests: sampleTests, compatibility: sample }
    : { journey, tests, compatibility: content });
  const selected = ranked[index];
  const focus = subjects[journey.testId]?.[0] || themes.find(t => t.name === journey.topic)?.name;
  return <Page title={example ? 'Аня и Вера' : 'Карточки для двоих'} onBack={onClose}>
    <div className="friends-stack" ref={top}>
      {example && <div className="ui-card friends-stack">
        <b>Пример совместимости</b><p>{sample}</p>
        <p className="ui-secondary">У Ани пройден тест «Умение слушать».</p>
      </div>}
      <div className="ui-card friends-stack">
        <ClayText as="h3" text="Какой разговор тебе сейчас по силам?" />
        <div className="ui-segmented" role="group" aria-label="Глубина разговора">
          {depths.map((label, i) => <button key={label} aria-pressed={i === depth} onClick={() => setDepth(i)}>{label}</button>)}
        </div>
        <div className="friends-card-index">
          <span>{index + 1} из {ranked.length}</span>
          <button onClick={() => setIndex((index + 1) % ranked.length)}><RefreshCw size={16}/> Другая карточка</button>
        </div>
        <Card key={depth + '-' + index} deck={selected} depth={depth} />
      </div>
      {!example && <>
        <div className="friends-stack ui-card">
          <strong>Как подобраны темы</strong>
          {concerns[journey.concern] && <p>Тема разгрузки головы — «{concerns[journey.concern]}».</p>}
          {focus && <p>Сейчас в фокусе «{focus}».</p>}
          {result && <p>Учтён результат теста «{subjects[result.id]?.[0] || result.name}».</p>}
          {content && ranked.some(d => d.matched) && <p>В совместимости нашлись темы для разговора. Начни с карточки «{ranked.find(d => d.matched).title}».</p>}
          {!focus && !result && !content && !concerns[journey.concern] && <p>Начнём с общих вопросов. Можно подобрать карточки под свою ситуацию.</p>}
          <button className="ui-button ui-button--secondary" onClick={() => setTuning(true)}>
            Подобрать тему <ChevronRight size={16} />
          </button>
        </div>
        {tuning && <Tune tests={tests} onClose={() => setTuning(false)} onPick={pick => {
          setJourney(pick); setDepth(0); setIndex(0); setTuning(false);
          top.current.closest('.overflow-y-auto').scrollTop = 0;
        }} />}
      </>}
    </div>
  </Page>;
}

export default function Conversation({ content, showExample }) {
  const [mode, setMode] = useState(null);
  return <section className="ui-card friends-stack">
    <div className="friends-heading">
      <img src={friends} alt="" width="68" height="68" />
      <div><ClayText as="h3" text="Карточки для двоих" />
        <p className="ui-secondary">{content ? 'Продолжите разговор о вашей совместимости.' : 'От лёгкого вопроса до разговора по душам.'}</p>
      </div>
    </div>
    <button className="ui-button ui-button--primary" onClick={() => setMode('own')}>Выбрать карточку</button>
    {showExample && <button className="ui-button ui-button--secondary" onClick={() => setMode('example')}>Пример Ани и Веры</button>}
    {mode && <Deck content={content} example={mode === 'example'} onClose={() => setMode(null)} />}
  </section>;
}
