import { lazy, Suspense, useEffect, useEffectEvent, useState } from 'react';
import { ChevronDown, BookOpen } from 'lucide-react';
import { useProfile } from '../../../context/profile';
import { currentUser } from '../../../utils/platform';
import ResultContent from '../../../components/ResultContent';
import { categoryBanners } from '../../tests/categoryBanners';
import { DiaryTopicArt } from '../../tests/DiaryTopicBanner';
import { nextTestStep } from '../../tests/testProgress';
import { subjects } from '../picker';
import { DiscussionButtons } from '../../tests/ResultDiscussion';
import { askResult, discussTest, dismissTest } from './chatTests';
import DiaryChat from './DiaryChat';
import './chat-tests.css';
import './topic-chat.css';

const TestRunner = lazy(() => import('../../tests/TestRunner'));

function Source({ test }) {
  return <details className="chat-source" onToggle={event => {
    if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: 'start' });
  }}>
    <summary><BookOpen size={16} />На чём основан вывод?<ChevronDown size={16} /></summary>
    <div>
      <strong>{test.name}</strong>
      <ResultContent content={test.result_text} titles={[test.name, 'Результат', 'Твой результат']}
        testResult contents={false} />
    </div>
  </details>;
}

// Раннер и нативное окно чата показываются по очереди. Редактор с черновиком
// остаётся смонтированным, в том числе при выходе посередине теста.
export default function ChatWithTests({ sendResult, ...props }) {
  const { state, change, owner, pending, dictation } = props;
  const { profile } = useProfile();
  const [runner, run] = useState(null);
  const [completed, setCompleted] = useState(null);
  // Запускаем только новый разговор. При возврате используем сохранённую пару
  // или тот же идентификатор незавершённой отправки через «Повторить».
  const start = useEffectEvent(() => {
    if (props.discussion?.question && !state.turns.length && !state.outgoing) {
      sendResult(askResult(state, props.discussion));
    }
  });
  useEffect(() => {
    const timer = setTimeout(start, 0);
    return () => clearTimeout(timer);
  }, []);
  if (runner) {
    const { test, category } = runner;
    return <Suspense fallback={<p role="status">Открываю тест…</p>}>
      <TestRunner ownerId={owner} test={test} categoryName={category} categoryStyle={categoryBanners[category]}
        resume onClose={() => run(null)} onGuideResult={data => {
          if (currentUser()?.id !== owner) return;
          setCompleted({ ...test, passed: true, result_text: data.result, discussion: data.discussion });
          run(null);
          sendResult(discussTest(state, test.id, data.discussion?.progress_id));
        }} />
    </Suspense>;
  }

  function card(link, latest) {
    if (link.dismissed || !subjects[link.id]) return null;
    const category = profile.categories.find(c => c.tests.some(t => t.id === link.id));
    const test = completed?.id === link.id ? completed : category?.tests.find(t => t.id === link.id);
    if (!test) return null;
    if (link.kind === 'source') {
      const turn = state.turns.find(t => t.test === link);
      const result = turn?.resultQuestion;
      if (!test.passed || !test.result_text || (result?.testId === test.id &&
          result.progressId !== test.discussion?.progress_id)) return null;
      return <>
        <Source test={test} />
        {latest && turn?.discussId === test.id && test.discussion && !pending && !state.outgoing &&
          <details className="chat-source" onToggle={event => {
            if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: 'nearest' });
          }}>
            <summary>Обсудить с дневником<ChevronDown size={16} /></summary>
            <DiscussionButtons discussion={test.discussion} disabled={dictation.busy}
              onAsk={question => {
                if (question) sendResult(askResult(state, {
                  testId: test.id, progressId: test.discussion.progress_id, question,
                }));
                else document.querySelector('.chat-field textarea')?.focus();
              }} />
          </details>}
      </>;
    }
    if (!latest || state.style === 'listen' || state.outgoing || test.passed || pending) return null;
    const [title, goal] = subjects[test.id];
    const { progress } = nextTestStep(owner, [test]);
    return <section className="chat-offer" aria-label="Подходящий тест">
      <div>
        <DiaryTopicArt testId={test.id} />
        <div><h3>{title}</h3>
          <small>{progress ? 'Вопрос ' + progress.question + ' из ' + progress.total : '20 вопросов · около 3 минут'}</small>
        </div>
      </div>
      <p>{goal}?</p>
      <button type="button" className="ui-button ui-button--primary" disabled={dictation.busy}
        onClick={() => run({ test, category: category.name.trim() })}>{progress ? 'Продолжить тест' : 'Пройти тест'}</button>
      <button type="button" onClick={() => {
        change(dismissTest(state, link));
        document.querySelector('.chat-field textarea')?.focus();
      }}>Продолжить разговор</button>
    </section>;
  }
  return <DiaryChat {...props} testCard={card} />;
}
