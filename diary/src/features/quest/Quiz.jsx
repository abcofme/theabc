import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, Star } from 'lucide-react';
import { lazyScreen } from '../../components/lazyScreen';
import ResultContent from '../../components/ResultContent';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { subjects, themes, totalQuestions } from '../diary/picker';
import { illustrations } from '../diary/topicArt';
import { rememberMatch } from '../path/journey';
import { categoryBanners } from '../tests/categoryBanners';
import { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import { nextTestStep } from '../tests/testProgress';
import { preview, readQuiz, saveQuiz, selection, suggestedTopic } from './quiz';
import './quiz.css';

const TestRunner = lazyScreen(() => import('../tests/TestRunner'));

function Topics({ concern, choose }) {
  return <>
    <h2 className="q-title">О чём думаешь?</h2>
    <p className="q-copy">За пять вопросов подберём твой тест</p>
    <div className="q-grid quiz-grid">
      {themes.map(({ name }, i) => <button key={name} type="button" className={'q-tile q-tile-' + i + ' quiz-tile'}
        data-suggested={suggestedTopic(concern) === i} onClick={() => choose(i)}>
        {suggestedTopic(concern) === i && <span><Star size={14} fill="currentColor" />Советую</span>}
        <img src={illustrations[i].image} alt="" draggable="false" />
        {name}
      </button>)}
    </div>
  </>;
}

function Result({ test, onQuestion }) {
  const [expanded, expand] = useState(false);
  const { id, name, result_text: text, diary_questions: questions } = test;
  const summary = preview(text, name);
  return <>
    <section className="quiz-prize">
      <div className="quiz-heading">
        <DiaryTopicArt testId={id} />
        <div><small>Твой результат</small><h2>{subjects[id][0]}</h2></div>
      </div>
      {expanded ? <ResultContent content={text} titles={[name, 'Результат', 'Твой результат']} contents={false} testResult />
        : <p>{summary}</p>}
      {text && text.trim() !== summary &&
        <button type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          {expanded ? 'Свернуть' : 'Весь результат'}
        </button>}
    </section>
    <h2 className="q-title quiz-ask">Что спросить у дневника?</h2>
    <div className="quiz-options">
      {questions.map(question => <button type="button" key={question} className="q-option quiz-answer"
        onClick={() => onQuestion({ testId: id, question })}>
        {question}<ChevronRight size={20} />
      </button>)}
    </div>
  </>;
}

function QuizRun({ ownerId, runId, concern, onBack, onQuestion }) {
  const { profile, refreshProfile } = useProfile();
  const [state, setState] = useState(() => readQuiz(ownerId, runId, concern));
  const [showAll, list] = useState(false);
  const [target, start] = useState(null);
  const [submission, submitted] = useState(null);
  const scene = useRef(null);
  const theme = themes[state.topic];
  const catalog = profile.categories.flatMap(c => c.tests);
  const { question, history, ranked, unclear } = selection(theme, state.answers, catalog);
  const selected = ranked?.find(item => item.id === state.selectedId);
  const choosing = showAll || (unclear && !selected);
  const match = choosing ? null : selected ?? ranked?.[0];
  const id = match?.id;
  const test = match?.test;
  const result = test?.passed ? test : id && submission?.id === id ? submission : null;
  const category = id && profile.categories.find(c => c.tests.includes(test))?.name.trim();
  const progress = test && !result && nextTestStep(ownerId, [test]).progress;
  const stage = question ? 'question-' + history.length : !theme ? 'topics' : choosing ? 'choose' : result ? 'result' : 'match';

  useEffect(() => {
    if (id) rememberMatch(theme.name, id, subjects[id][1]);
  }, [theme, id]);

  useLayoutEffect(() => {
    scene.current.closest('.quest')?.scrollTo(0, 0);
  }, [stage, id]);

  const move = next => {
    list(false);
    saveQuiz(ownerId, runId, concern, next);
    setState(next);
  };
  const answer = index => {
    const value = question.final && index !== -1 ? question.options[index].ids[0] : index;
    move({ topic: state.topic, answers: [...state.answers.slice(0, history.length), value] });
  };
  const back = () => {
    if (showAll) return list(false);
    if (!theme) return onBack();
    if (selected && unclear) return move({ ...state, selectedId: null });
    move({ topic: history.length ? state.topic : null, answers: state.answers.slice(0, history.length - 1) });
  };
  const launch = () => {
    move({ ...state, selectedId: id });
    start(scene.current.closest('.quest') || document.body);
  };
  const finish = data => {
    submitted({ id, name: test.name, result_text: data.result, diary_questions: data.diary_questions });
    start(null);
  };

  return <div ref={scene} className="q-scene quiz-scene" key={stage} inert={!!target && !result}>
    {!theme ? <Topics concern={concern} choose={topic => move({ topic, answers: [] })} />
      : question ? <>
        <div className="quiz-count">
          <img src={illustrations[state.topic].image} alt="" draggable="false" />
          <span>{history.length + 1} из {totalQuestions}</span>
        </div>
        <h2 className="q-title quiz-prompt">{question.title}</h2>
        <div className="quiz-options">
          {question.options.map(({ label }, i) => <button key={label} type="button" className="q-option quiz-answer"
            onClick={() => answer(i)}>{label}<ChevronRight size={20} /></button>)}
        </div>
      </> : !ranked.length ? <h2 className="q-title">Пока нет тестов. Выбери другую тему</h2>
      : choosing ? <>
        <h2 className="q-title">{unclear ? 'Что тебе ближе?' : 'Выбери тест'}</h2>
        <div className="quiz-options">
          {ranked.map(item => <button key={item.id} type="button" className="q-option quiz-answer quiz-choice"
            onClick={() => move({ ...state, selectedId: item.id })}>
            <DiaryTopicArt testId={item.id} />
            <span>{subjects[item.id][0]}{item.test.passed && <small><Check size={14} />Результат готов</small>}</span>
            <ChevronRight size={20} />
          </button>)}
        </div>
      </> : result ? result.diary_questions?.length ?
        <Result test={result} onQuestion={onQuestion} />
        : <button type="button" className="q-main" onClick={refreshProfile}>Обновить результат</button>
      : <>
        <div className="quiz-award"><DiaryTopicArt testId={id} /></div>
        <p className="quiz-caption">{progress ? 'Продолжим?' : 'Твой тест'}</p>
        <h2 className="q-title">{subjects[id][0]}</h2>
        <p className="q-copy">{subjects[id][1]}?</p>
        <button type="button" className="q-main" onClick={launch}>
          {progress ? 'Продолжить тест' : 'Пройти тест'} <ArrowRight size={22} />
        </button>
        {target && <TestRunner ownerId={ownerId} test={test} resume categoryName={category}
          categoryStyle={categoryBanners[category]} onClose={() => start(null)} quest={{ target, onResult: finish }} />}
      </>}
    <div className="quiz-nav">
      <button type="button" className="q-link" onClick={back}><ArrowLeft size={17} /> Назад</button>
      {question && <button type="button" className="q-link" onClick={() => answer(-1)}>Пока не знаю</button>}
      {match && ranked.length > 1 && <button type="button" className="q-link" onClick={() => list(true)}>Другой тест</button>}
    </div>
  </div>;
}

export default function Quiz(props) {
  const ownerId = currentUser()?.id;
  return <QuizRun key={[ownerId, props.runId, props.concern].join('/')} ownerId={ownerId} {...props} />;
}
