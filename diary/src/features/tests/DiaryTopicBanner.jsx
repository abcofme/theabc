import { useId } from 'react';
import { ArrowRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useProfile } from '../../context/profile';
import { formatLeaves } from '../diary/utils';
import { diaryTopic } from './diaryTopics';
import diaryAnswers from '../../assets/tests/diary-answers.webp';

const sheets = import.meta.glob('../../assets/tests/diary-topics/*.webp', { eager: true, query: '?url', import: 'default' });

export default function DiaryTopicBanner({ testId, bonusAmount, onOpen, unlock = false }) {
  const titleId = useId();
  const { profile, isPremium } = useProfile();
  const { topic, question, sheet, position } = diaryTopic(testId);
  const art = !unlock && sheets[`../../assets/tests/diary-topics/${sheet}.webp`];
  // Пока профиль обновляется, на балансе ещё нет бонуса за этот тест.
  const credited = profile.categories.some(category => category.tests.some(test => test.id === testId && test.passed));
  const balance = profile.balance + (credited ? 0 : bonusAmount);
  const price = profile.prices.diary_answer;

  return (
    <section className="diary-answers-banner" aria-labelledby={titleId}>
      <div>
        {unlock ? (
          <ClayText as="h3" id={titleId} className="diary-answers-banner__unlock" text="Теперь доступны ответы дневника" />
        ) : (
          <h3 id={titleId}>
            Теперь дневник может поговорить{' '}
            <ClayText className="diary-answers-banner__topic" text={topic} />
          </h3>
        )}
        <p className="ui-secondary">
          {unlock ? 'Дневник учтёт результат теста и поможет понять твою реакцию.' : question}
        </p>
        <button type="button" className="ui-button ui-button--primary" onClick={() => onOpen(question)}>
          Открыть дневник <ArrowRight size={18} />
        </button>
        {!isPremium && balance < price && <p className="ui-muted">Для ответа нужно {formatLeaves(price)}</p>}
      </div>
      <span className="diary-answers-banner__art" aria-hidden="true" style={{
        backgroundImage: `url("${art || diaryAnswers}")`,
        backgroundPosition: art ? position : 'center',
        backgroundSize: art ? '200%' : 'contain',
      }} />
    </section>
  );
}
