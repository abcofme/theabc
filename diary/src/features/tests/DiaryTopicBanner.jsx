import useQuestions from '../quest/useQuestions';
import { useId } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { diaryTopic } from './diaryTopics';
import diaryAnswers from '../../assets/tests/diary-answers.webp';
import '../diary/journey.css';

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

export default function DiaryTopicBanner({ questions, testId, onClose, unlock = false, caption = 'По результату теста' }) {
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
    <section className="ui-card journey-topics" aria-labelledby={titleId}>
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
