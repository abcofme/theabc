import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react';
import speech from '../../../assets/icons/message-circle.webp';
import mirror from '../../../assets/intro/topic-self.webp';
import tests from '../../../assets/tests/diary-answers.webp';
import heart from '../../../assets/intro/topic-relationships.webp';
import { subjects } from '../picker';
import { askResult, profileQuestion } from './chatTests';
import './chat-welcome.css';

const paths = [
  ['situation', 'Обсудить ситуацию', speech, 'Что случилось? Можешь начать с того момента, который особенно запомнился.'],
  ['self', 'Разобраться в себе', mirror, 'Что тебе интересно понять про себя? Можно начать с мысли или реакции, которая тебя удивила.'],
  ['tests', 'Обсудить мои тесты', tests],
  ['listen', 'Просто выговориться', heart, 'Я рядом. Пиши как есть, даже если всё вперемешку. Просто послушаю.'],
];

function TestQuestions({ catalog, run, state, send, disabled }) {
  const ready = catalog.filter(t => t.passed && t.discussion && t.result_text);
  const items = ready.length ? ready : catalog.filter(t => !t.passed);
  const single = ready.length === 1;
  const prompts = [
    single ? 'Что мой результат говорит обо мне?' : 'Что общего в моих результатах?',
    'Какая работа мне подходит по моим тестам?',
    'Как мои результаты проявляются в отношениях?',
  ];
  return <>
    <div className="chat-bubble">
      {single ? 'Можем обсудить твой результат «' + subjects[ready[0].id][0] + '». Что тебе интересно?'
        : ready.length ? 'Могу сопоставить твои результаты или объяснить один из них. Выбери вопрос или напиши свой.'
          : 'Пока нет пройденных тестов. Можно выбрать первый или просто рассказать, что хочется понять.'}
    </div>
    {!!ready.length && <div className="result-questions">
      {prompts.map(q => <button type="button" className="ui-button ui-button--secondary" key={q}
        disabled={disabled} onClick={() => send(profileQuestion(state, q))}>
        <span>{q}</span><ChevronRight size={18} />
      </button>)}
    </div>}
    {!single && !!items.length && <div className="chat-select-test"><select className="ui-input" aria-label="Выбрать тест" disabled={disabled} value=""
      onChange={event => {
        const test = items.find(row => row.id === Number(event.target.value));
        if (!test) return;
        if (!test.passed) return run(test);
        send(askResult(state, {
          testId: test.id, progressId: test.discussion.progress_id,
          question: 'Что для меня значит результат теста «' + subjects[test.id][0] + '»?',
        }));
      }}>
      <option disabled value="">{ready.length ? 'Разобрать один тест' : 'Выбрать тест'}</option>
      {items.map(test => <option value={test.id} key={test.id}>{subjects[test.id][0]}</option>)}
    </select><ChevronDown size={18} aria-hidden="true" /></div>}
  </>;
}

// Знакомство и выбор темы — часть интерфейса. Они не становятся репликами автора.
export default function ChatWelcome({ state, change, catalog, run, send, disabled, history }) {
  const choice = paths.find(([style]) => style === state.style);
  const first = !history.archive.length && !history.more;
  if (!choice) return <div className="chat-welcome">
    <div className="chat-bubble">{first
      ? 'Привет! Я твой дневник 👋\nМогу просто выслушать или помочь разобраться в себе. Учитываю твои записи и тесты.'
      : 'Я рядом. О чём хочется поговорить?'}
    </div>
    <div className="chat-paths" role="group" aria-label="Начать разговор">
      {paths.map(([style, label, icon]) => <button type="button" key={style} disabled={disabled}
        onClick={() => change({ ...state, style })}>
        <img src={icon} width={44} height={44} alt="" draggable="false" />
        <span>{label}</span>
      </button>)}
    </div>
  </div>;
  return <div className="chat-welcome">
    <button className="chat-day" type="button" disabled={disabled} onClick={() => change({ ...state, style: undefined })}>
      <ArrowLeft size={16} />К другим темам
    </button>
    {choice[0] === 'tests'
      ? <TestQuestions catalog={catalog} state={state} run={run} send={send} disabled={disabled} />
      : <div className="chat-bubble">{choice[3]}</div>}
  </div>;
}
