import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronRight, ChevronUp, Star } from 'lucide-react';
import { useProfile } from '../../context/profile';
import { useBackHandler } from '../../navigation/backStack';
import { currentUser } from '../../utils/platform';
import { subjects, themes, totalQuestions } from '../diary/picker';
import { illustrations } from '../diary/topicArt';
import { rememberMatch } from '../path/journey';
import RecommendedTest from '../tests/RecommendedTest';
import { DiaryTopicArt, ResultQuestions, TestPreview } from '../tests/DiaryTopicBanner';
import useQuestions from './useQuestions';
import { recommend, situation } from './context';
import { previousQuizStep, quizResult, readQuiz, saveQuiz, selection } from './quiz';
import './quest.css';
import './quiz.css';

function Topics({ suggested, choose }) {
  return <>
    <h2 className="q-title">О чём думаешь?</h2>
    <div className="q-grid quiz-grid">
      {themes.map(({ name }, i) => <button key={name} type="button" className="q-tile quiz-tile"
        data-suggested={suggested === i} onClick={() => choose(i)}>
        {suggested === i && <span><Star size={14} fill="currentColor" />Советую</span>}
        <img src={illustrations[i].image} alt="" draggable="false" />
        {name}
      </button>)}
    </div>
  </>;
}

function Result({ test, onQuestion, retake, concern, hint = 0 }) {
  const { id, name, diary_questions: questions } = test;
  const { refreshProfile } = useProfile();
  const discussion = import.meta.env.BASE_URL === '/test/' && test.discussion;
  const { rows, loading, guideKey } = useQuestions(id, discussion ? null : questions, concern, hint);
  return <>
    <TestPreview test={test} retake={retake} guided>
      <div className="quiz-heading">
        <DiaryTopicArt testId={id} />
        <h2>{subjects[id]?.[0] ?? name}</h2>
      </div>
    </TestPreview>
    {discussion ? <ResultQuestions discussion={discussion} testId={id} /> : questions?.length ? <>
      <h2 className="q-title quiz-ask">Что спросить у дневника?</h2>
      <div className="quiz-options">
        {loading ? <p role="status" className="q-copy">Подбираю 4 вопроса по результату…</p> : rows.map(question => <button type="button" key={question} className="q-option quiz-answer"
          onClick={() => onQuestion({ testId: id, question, guideKey })}>
          {question}<ChevronRight size={20} />
        </button>)}
      </div>
    </> : <button type="button" className="q-main" onClick={refreshProfile}>Обновить результат</button>}
  </>;
}

export default function Quiz({ guide, active, onOpen, onRetake, incoming, clearResult }) {
  const { run: { runId, concern, hint }, onBack, onQuestion } = guide;
  const ownerId = currentUser()?.id;
  const { profile } = useProfile();
  const context = situation(hint, concern, guide.note);
  const [state, setState] = useState(() => {
    const saved = readQuiz(ownerId, runId, concern, hint);
    return { ...saved, topic: saved.topic ?? context.topic };
  });
  const [showAll, list] = useState(false);
  const [folded, fold] = useState(false);
  const [handled, mark] = useState(null);
  const panel = useRef(null);
  const panelId = useId();
  const theme = themes[state.topic];
  const catalog = profile.categories.flatMap(c => c.tests);
  const { question, history, ranked, unclear } = selection(theme, state.answers, catalog);
  const selected = ranked?.find(item => item.id === state.selectedId);
  const match = showAll ? null : selected ?? recommend(ranked, history, context.test);
  const choosing = ranked?.length > 0 && !match;

  // Выбор в обычном каталоге работает и при свёрнутой подсказке.
  if (incoming && handled !== incoming) {
    mark(incoming);
    fold(false);
    list(false);
    setState({ ...state, catalogId: incoming.id });
  }
  // Прошлые результаты открываем только по нажатию или после прохождения теста.
  const result = quizResult(catalog, state.catalogId, incoming);
  const test = result ?? match?.test;
  const id = test?.id;
  const stage = result ? 'result' : question ? 'question-' + history.length
    : !theme ? 'topics' : choosing ? 'choose' : 'match';

  useEffect(() => {
    saveQuiz(ownerId, runId, concern, state, hint);
  }, [ownerId, runId, concern, state, hint]);

  useEffect(() => {
    if (!active || !id) return;
    const topic = themes.find(t => t.ids.includes(id));
    if (topic) rememberMatch(topic.name, id, subjects[id][1]);
  }, [active, id]);

  useLayoutEffect(() => {
    const node = panel.current;
    const pane = node.closest('.app-main');
    if (!pane || !node.getClientRects().length || folded) return;
    if (stage === 'topics') {
      pane.scrollTop = 0;
      return;
    }
    const top = node.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (top < 0 || top + node.offsetHeight > pane.clientHeight - 92) {
      pane.scrollTo({ top: pane.scrollTop + top - 8 });
    }
  }, [stage, id, folded, incoming]);

  const move = next => {
    if (incoming) clearResult();
    list(false);
    setState({ ...next, catalogId: null });
  };
  const answer = index => {
    const value = question.final && index !== -1 ? question.options[index].ids[0] : index;
    move({ topic: state.topic, answers: [...state.answers.slice(0, history.length), value] });
  };
  const changeTopic = () => move({ topic: null, answers: [] });
  const back = () => {
    if (showAll) return list(false);
    if (!result && ranked?.length === 0) return changeTopic();
    const previous = previousQuizStep(state, history, result);
    if (previous) move(previous);
    else onBack();
  };
  useBackHandler(active && !folded, back, { keepLayout: true });
  const launch = () => {
    move({ ...state, selectedId: id });
    onOpen(test, true);
  };
  const title = result ? 'Твой результат' : match ? 'Твой тест' : 'Подбор теста';
  return <section ref={panel} className="quest quiz-guide" aria-label="Подбор теста">
    <button className="quiz-toggle" type="button" aria-controls={panelId} aria-expanded={!folded}
      onClick={() => fold(!folded)}>
      <strong>{title}</strong>
      {!result && !theme && !folded && <span>5 вопросов</span>}
      <span>{folded ? 'Развернуть' : 'Свернуть'}{folded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</span>
    </button>
    <div id={panelId} hidden={folded}>
      <div className="q-scene quiz-scene" key={stage + ':' + id}>
        {result ?
          <Result key={id} concern={concern} hint={hint} test={result} onQuestion={question => { clearResult(); onQuestion(question); }} retake={() => onRetake(result)} />
        : !theme ? <Topics suggested={context.topic} choose={topic => move({ topic, answers: [] })} />
        : question ? <>
          <div className="quiz-count">
            <img src={illustrations[state.topic].image} alt="" draggable="false" />
            <span>{history.length + 1} из {totalQuestions}</span>
            {history.length === 0 && <button type="button" className="q-link" onClick={changeTopic}>Другая тема</button>}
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
              <span>{item.test.name}{item.test.passed && <small><Check size={14} />Уже пройден</small>}</span>
              <ChevronRight size={20} />
            </button>)}
          </div>
        </> : <>
          <h2 className="q-title">{test.name}</h2>
          <p className="q-copy">{subjects[id][1]}?</p>
          <div className="q-bubble">
            <b>{unclear ? 'Мой совет для начала' : 'Почему этот тест'}</b>
            {match.reasons.length ? 'По твоим ответам ' + match.reasons.slice(0, 2).map(s => '«' + s + '»').join(' и ')
              : context.topic === state.topic ? 'По теме «' + context.label + '»' : themes[state.topic].name}
          </div>
          {test.passed && <p className="q-copy">Этот тест уже пройден.</p>}
          <RecommendedTest test={test} open={launch} retake={onRetake} />
        </>}
        <div className="quiz-nav">
          <button type="button" className="q-link" onClick={back}><ArrowLeft size={17} />{result ? 'К подбору' : 'Назад'}</button>
          {!theme && !result && <button type="button" className="q-link" onClick={guide.pause}>Без подсказок</button>}
          {!result && question && <button type="button" className="q-link" onClick={() => answer(-1)}>Пока не знаю</button>}
          {!result && match && ranked.length > 1 &&
            <button type="button" className="q-link" onClick={() => { clearResult(); list(true); }}>Другой тест</button>}
        </div>
      </div>
    </div>
  </section>;
}
