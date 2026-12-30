import { useId } from 'react';
import { ChevronRight, MessageCirclePlus } from 'lucide-react';
import ClayText from '../../components/ClayText';
import { useAppNav } from '../../navigation/appNav';
import { useTheme } from '../../context/theme';
import { subjects } from '../diary/picker';
import { DiaryTopicArt } from './DiaryTopicBanner';
import './result-discussion.css';

export function DiscussionButtons({ discussion, onAsk, disabled }) {
  return <div className="result-questions">
    {discussion.questions.map((question, index) => (
      <button key={question} type="button" disabled={disabled}
        className="ui-button ui-button--secondary" onClick={() => onAsk(question, index)}>
        <span>{question}</span><ChevronRight size={19} />
      </button>
    ))}
    <button type="button" disabled={disabled} className="ui-button ui-button--quiet" onClick={() => onAsk(null, 'own')}>
      <MessageCirclePlus size={19} />Задать свой вопрос
    </button>
  </div>;
}

export default function ResultDiscussion({ testId, discussion, onClose }) {
  const titleId = useId();
  const { today } = useTheme();
  const { navigate } = useAppNav();
  const ask = (question, slot) => {
    onClose?.();
    navigate({ tab: 'diary', date: today, compose: true, discussion: {
      testId, progressId: discussion.progress_id, title: subjects[testId]?.[0] || 'Результат теста', question, slot,
    } });
  };
  return <section className="ui-card journey-topics result-discussion" aria-labelledby={titleId}>
    <div className="journey-say">
      <ClayText as="h3" id={titleId} text="Обсудить с дневником" />
      <DiaryTopicArt testId={testId} />
    </div>
    <DiscussionButtons discussion={discussion} onAsk={ask} />
  </section>;
}
