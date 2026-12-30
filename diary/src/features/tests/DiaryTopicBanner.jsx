import useQuestions from '../quest/useQuestions';
import { lazy, Suspense, useId, useState } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ResultContent from '../../components/ResultContent';
import { useTheme } from '../../context/theme';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { preview } from '../quest/quiz';
import { diaryTopic } from './diaryTopics';
import diaryAnswers from '../../assets/tests/diary-answers.webp';
import '../diary/journey.css';

const Discussion = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./ResultDiscussion')) : null;

export function ResultQuestions({ discussion, ...props }) {
  if (!Discussion || !discussion) return <Topics {...props} />;
  return <Suspense fallback={<p role="status">Открываю вопросы…</p>}>
    <Discussion {...props} discussion={discussion} />
  </Suspense>;
}

const sheets = import.meta.glob('../../assets/tests/diary-topics/*.webp', { eager: true, query: '?url', import: 'default' });

export function DiaryTopicArt({ testId }) {
  const { sheet, position } = diaryTopic(testId);
  const art = sheets[`../../assets/tests/diary-topics/${sheet}.webp`];
  return <span className="journey-topic-art" aria-hidden="true" style={{
    backgroundImage: `url("${art || diaryAnswers}")`,
    backgroundPosition: art ? position : 'center',
    backgroundSize: art ? '200%' : 'contain',
  }} />;
}

// Единый порядок и для только что пройденного теста, и для сохранённого результата.
export function TestResult({ name, text, questions, testId, onClose, unlock, discussion }) {
  const result = <ResultContent content={text || 'Нет детального описания результата.'} titles={[name, 'Результат']}
    contents={false} variant="document" clayHeadings testResult />;
  const topics = discussion || questions?.length ? <ResultQuestions discussion={discussion} testId={testId} questions={questions} onClose={onClose} unlock={unlock}
    afterResult /> : null;
  return <>{result}{topics}</>;
}

export function TestPreview({ test, retake, guided = false, children }) {
  const [expanded, expand] = useState(false);
  const { name, result_text: text } = test;
  return <section className={guided ? 'quiz-prize' : 'ui-card'}>
    {children || <h3 className="text-lg font-bold mb-2">Твой результат</h3>}
    {expanded ? <ResultContent content={text} titles={[name, 'Результат', 'Твой результат']} contents={false} testResult />
      : <p>{text ? preview(text, name) : 'Нет детального описания результата.'}</p>}
    {text && <button type="button" className={guided ? undefined : 'ui-button ui-button--quiet mt-2'}
      aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? 'Свернуть' : 'Весь результат'}
    </button>}
    {expanded && retake && <button type="button" onClick={retake}>Пройти заново</button>}
  </section>;
}

// При выборе вопроса из дневника сама страница результата не открывается.
function SavedResult({ testId }) {
  const { profile } = useProfile();
  const test = profile.categories.flatMap(c => c.tests).find(t => t.id === testId && t.passed);
  return test?.result_text ? <TestPreview test={test} /> : null;
}

export default function DiaryTopicBanner(props) {
  return <>
    <SavedResult key={props.testId} testId={props.testId} />
    <ResultQuestions {...props} />
  </>;
}

function Topics({ questions, testId, onClose, unlock = false, caption = 'По результату теста', afterResult = false }) {
  const titleId = useId();
  const { today } = useTheme();
  const { navigate } = useAppNav();
  const { rows, loading, guideKey } = useQuestions(testId, questions);
  if (!questions?.length) return null;
  const openDiary = question => {
    onClose();
    navigate({ tab: 'diary', date: today, focus: { test_id: testId, question, guide_key:guideKey } });
  };
  return (
    <section className={afterResult ? 'ui-card journey-topics mt-5 mb-0!' : 'ui-card journey-topics'} aria-labelledby={titleId}>
      <div className="journey-say">
        <div>
          <ClayText as="h3" id={titleId} text="Что спросить у дневника?" />
          <p className="ui-secondary mt-1">{unlock ? 'Теперь дневник может ответить' : caption}</p>
        </div>
        <DiaryTopicArt testId={unlock ? null : testId} />
      </div>
      {loading ? <p role="status">Подбираю 4 вопроса по результату…</p> : rows.map(question => (
        <button key={question} type="button" className="ui-row" onClick={() => openDiary(question)}>
          <span className="flex-1">{question}</span><ChevronRight className="profile-tile__arrow" size={16} />
        </button>
      ))}
    </section>
  );
}
