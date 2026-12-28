import { appStorage, isDemo } from '../guide/mode.js';
import { useState, useEffect, useRef } from 'react';
import { createPortal, preload } from 'react-dom';
import { ArrowLeft, ArrowRight, Undo2, Wand2, LoaderCircle, BalanceLeaf } from '../../components/ClayIcon';
import Spinner from '../../components/Spinner';
import ClayBanner from '../../components/ClayBanner';
import ClayText from '../../components/ClayText';
import ResultContent from '../../components/ResultContent';
import ScreenState from '../../components/ScreenState';
import { symbolSprite } from '../../components/clayFont';
import { useTheme } from '../../context/theme';
import { readTestProgress, saveTestProgress, clearTestProgress, resumeTestProgress, swipeOptions } from './testProgress';
import { questionIllustration, testIllustrationSources } from './questionIllustrations';
import { questionImages } from '../../utils/imagePreloader';
import { useBackHandler } from '../../navigation/backStack';
import { useAppNav, useErrorHandler } from '../../navigation/appNav';
import { useProfile, portraitState } from '../../context/profile';
import { api } from '../../utils/api';
import { formatLeaves } from '../diary/utils';
import { leavesForAnswers } from '../bonuses/testRewards';
import DiaryTopicBanner from './DiaryTopicBanner';
import { useGuide } from '../guide/context';
import { GuideIntro, GuideStep } from '../guide/Guide';
import './test-runner.css';

const WebApp = window.Telegram.WebApp;

const TUTORIAL_KEY = 'swipe_tutorial_seen';
// Примерно столько уходит на один ответ свайпом
const SECONDS_PER_QUESTION = 5;

function storage(action) {
  try {
    return action(appStorage());
  } catch {
    return null;
  }
}

// Прохождение теста отдельной страницей: старт, карточки-свайпы «да/нет», результат
export default function TestRunner({ ownerId, test, resume = false, categoryName, categoryStyle, onClose }) {
  const guide = useGuide();
  const { theme, winter, today } = useTheme();
  preload(symbolSprite(theme), { as: 'image' });
  const image = categoryStyle?.image;
  const { profile, refreshProfile, generatePortrait, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const handleError = useErrorHandler();
  const [saved] = useState(() => readTestProgress(ownerId, test.id));
  const [details, setDetails] = useState(null);
  const [index, setIndex] = useState(saved.index);
  const [answers, setAnswers] = useState(saved.answers);
  const [isStarted, setIsStarted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const submissionLock = useRef(false);
  const [submission, setSubmission] = useState(null);
  const result = submission?.result;
  const [showTutorial, setShowTutorial] = useState(() => !storage(s => s.getItem(TUTORIAL_KEY)));

  // Start while the introduction and question data are loading, with the resumed card first.
  useEffect(() => {
    const sources = testIllustrationSources(test, categoryStyle?.theme);
    questionImages.retain(sources);
    const start = Math.min(saved.index, Math.max(sources.length - 1, 0));
    return questionImages.preload([...sources.slice(start), ...sources.slice(0, start)]);
  }, [test, categoryStyle?.theme, saved.index]);

  // Swipe states
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [swipingOut, setSwipingOut] = useState(null);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    api(`/api/tests/${test.id}`)
      .then(data => {
        setDetails(data);
        // Вопросы могли измениться с прошлого раза: сохранённый прогресс не должен выйти за их число
        const restored = resumeTestProgress(saved, data.questions?.length || 0, data.questions);
        if (saved.answers.length && !restored.answers.length) clearTestProgress(ownerId, test.id);
        setIndex(restored.index);
        setAnswers(restored.answers);
        if (restored.pending || (resume && restored.index > 0)) setIsStarted(true);
        if (restored.pending) setSubmitError('Ответы сохранены. Повтори отправку результата.');
      })
      .catch(err => {
        handleError(err, 'Не удалось загрузить тест');
        onCloseRef.current();
      });
  }, [test.id, handleError, saved, ownerId, resume]);

  // Прогресс сохраняется, чтобы продолжить с того же вопроса
  useEffect(() => {
    if (isStarted && !isSubmitting && !result) {
      saveTestProgress(ownerId, test.id, { answers, index, total: details?.questions?.length });
    }
  }, [ownerId, test.id, index, answers, isStarted, isSubmitting, result, details]);

  // Подсказка про свайпы — только на первом тесте, до первого касания или ответа
  const dismissTutorial = () => {
    if (!showTutorial) return;
    setShowTutorial(false);
    storage(s => s.setItem(TUTORIAL_KEY, '1'));
  };

  const exit = () => onClose();
  useBackHandler(true, exit);

  const submitAnswers = async (submittedAnswers) => {
    if (submissionLock.current) return;
    submissionLock.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const body = { answer_ids: submittedAnswers };
      if (isDemo && details.quick) body.quick = true;
      const data = await api(`/api/tests/${details.id}/submit`, { method: 'POST', body });
      setSubmission(data);
      if (data.saved) guide?.testSaved(test.id);
      clearTestProgress(ownerId, test.id);
      WebApp.HapticFeedback?.notificationOccurred('success');
      refreshProfile();
    } catch (err) {
      if (err.status === 422) {
        clearTestProgress(ownerId, test.id);
        setIsStarted(false);
        WebApp.showAlert('Вопросы изменились. Открой тест заново.');
        onCloseRef.current();
        return;
      }
      setSubmitError(err.message || 'Не удалось сохранить результат. Ответы сохранены на устройстве.');
    } finally {
      submissionLock.current = false;
      setIsSubmitting(false);
    }
  };

  const handleAnswerClick = (answerId) => {
    if (submissionLock.current || submitError || result) return;
    WebApp.HapticFeedback?.selectionChanged();
    const newAnswers = [...answers, answerId];
    setAnswers(newAnswers);
    if (index < details.questions.length - 1) { setIndex(previous => previous + 1); return; }
    saveTestProgress(ownerId, test.id, { answers: newAnswers, index, total: details.questions.length });
    submitAnswers(newAnswers);
  };

  const handleGoBack = () => {
    if (index > 0) {
      WebApp.HapticFeedback?.impactOccurred('light');
      setIndex(prev => prev - 1);
      setAnswers(prev => prev.slice(0, -1));
    }
  };

  const handleTouchStart = (e) => {
    if (swipingOut) return;
    dismissTutorial();
    startXRef.current = e.touches[0].clientX;
    currentXRef.current = startXRef.current;
    setIsDragging(true);
  };

  const handleTouchMove = (e) => {
    if (!isDragging) return;
    currentXRef.current = e.touches[0].clientX;
    setDragOffset(currentXRef.current - startXRef.current);
  };

  const executeSwipe = (direction) => {
    if (swipingOut || !swipe) return;
    const ans = swipe[direction];
    setSwipingOut(direction);
    setTimeout(() => {
      handleAnswerClick(ans.id);
      setDragOffset(0);
      setSwipingOut(null);
    }, 450);
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    if (dragOffset > 80) executeSwipe('right');
    else if (dragOffset < -80) executeSwipe('left');
    else setDragOffset(0);
  };

  const triggerSwipe = (direction) => {
    if (swipingOut) return;
    dismissTutorial();
    setIsDragging(false);
    setDragOffset(direction === 'right' ? 300 : -300);
    executeSwipe(direction);
  };

  const makePortrait = async () => {
    try {
      await generatePortrait();
      onClose();
      navigate({ tab: 'profile', page: 'portrait' });
    } catch (err) {
      handleError(err);
    }
  };

  const openDiary = (question) => {
    onClose();
    navigate({ tab: 'diary', question, date: today });
  };

  const questions = details?.questions || [];
  const illustration = questionIllustration(details || test, questions[index], categoryStyle?.theme);
  const nextIllustration = questionIllustration(details || test, questions[index + 1], categoryStyle?.theme);
  useEffect(() => {
    void questionImages.load(illustration);
    void questionImages.load(nextIllustration);
  }, [illustration, nextIllustration]);
  const minutes = Math.max(1, Math.round((questions.length * SECONDS_PER_QUESTION) / 60));
  const swipe = swipeOptions(questions[index]);
  const invalid = questions.some(q => !q.answers || q.answers.length < 2);
  const isAnswering = isStarted && !invalid && questions.length > 0 && !result && !isSubmitting && !submitError;
  const quickQuestion = isDemo && guide && !index && details?.guideQuestion;
  const startQuick = () => {
    setDetails({ ...details, quick: true, questions: [quickQuestion], bonus: null });
    setIsStarted(true);
  };
  const bonus = details?.bonus;
  const bonusTitle = bonus?.first_test ? 'За самый первый тест' : 'Бонус за первое прохождение';
  const answerBonusEarned = leavesForAnswers(bonus, answers.length + (swipingOut ? 1 : 0));
  const answerBonusGain = swipingOut ? answerBonusEarned - leavesForAnswers(bonus, answers.length) : 0;
  const bonusNote = bonus && (
    <p className="mt-3 text-center text-sm ui-secondary">
      {bonus.amount > 0 && <>{bonusTitle} · <strong className="text-[var(--ui-gold)]">+{formatLeaves(bonus.amount)}</strong></>}
      {!bonus.first_test && <span className="block">
        После завершения теста начислим 1 листик за каждые {bonus.answers_per_leaf} ответа. Оставшиеся ответы перейдут в следующий тест.
        {bonus.carried_answers > 0 && ` Уже учтено ответов — ${bonus.carried_answers} из ${bonus.answers_per_leaf}.`}
      </span>}
    </p>
  );

  return createPortal(
    <div className="app-overlay test-runner fixed inset-0 z-[60] flex flex-col bg-rose-950" data-test-theme={categoryStyle?.theme || 'personality'}>


      <header className={`relative z-10 shrink-0 w-full mx-auto flex items-center gap-2 px-4 pt-3 pb-2 ${result ? 'max-w-2xl' : 'max-w-md'}`}>
        {isStarted && !result && details ? (
          <>
            <span className="text-[var(--ui-secondary)] font-semibold text-sm whitespace-nowrap">Вопрос {index + 1} из {questions.length}</span>
            <div className="flex-1 h-2 bg-rose-900/50 rounded-full overflow-hidden">
              <div className="h-full bg-[var(--ui-sage)] transition-all duration-500 ease-out" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
            </div>
            <button
              onClick={handleGoBack}
              disabled={index === 0 || !isAnswering || !!swipingOut}
              aria-label="Предыдущий вопрос"
              className="ui-icon-button disabled:opacity-35 shrink-0"
            >
              <Undo2 size={20} />
            </button>
          </>
        ) : (
          <h2 className="page-title text-[var(--ui-text)] min-w-0 break-words"><ClayText text={test.name} /></h2>
        )}
      </header>

      <div className={`flex-1 min-h-0 overflow-y-auto px-4 pt-2 flex flex-col relative z-10 ${isAnswering ? 'pb-2' : 'pb-8'}`}>
        {!details ? (
          <Spinner className="flex-1" />
        ) : questions.length === 0 ? (
          <ScreenState title="В этом тесте пока нет вопросов" />
        ) : invalid ? (
          <ScreenState title="В этом тесте не хватает вариантов ответа" />
        ) : result ? (
          <div className="flex-1 flex flex-col max-w-2xl mx-auto w-full">
            {submission.bonus_amount > 0 && (
              <p className="ui-secondary mb-4" role="status">
                <BalanceLeaf size={20} className="mr-1" />
                <strong className="text-[var(--ui-gold)]">+{formatLeaves(submission.bonus_amount)}</strong>{' '}
                {submission.first_test ? 'за первый тест' : 'за прохождение теста'}
              </p>
            )}
            {guide && !isDemo && <div className="mb-5"><GuideStep resultId={test.id} onLeave={onClose} /></div>}
            {submission.saved && !guide && (
              <DiaryTopicBanner testId={test.id} bonusAmount={submission.bonus_amount} onOpen={openDiary} unlock={submission.first_test} />
            )}
            <ResultContent content={result} titles={[test.name, 'Результат']} contents={false} variant="document" clayHeadings testResult />
            {isDemo && guide && <div className="mt-5"><GuideStep resultId={test.id} onLeave={onClose} /></div>}
            {submission.first_test && !guide && !isDemo && (
              <div className="mt-6">
                <DiaryTopicBanner testId={test.id} bonusAmount={submission.bonus_amount} onOpen={openDiary} />
              </div>
            )}
              {!guide && portraitState(profile) === 'ready' ? (
                <div className="mt-6 border-t border-[var(--ui-text)]/10 pt-6">
                  <p className="text-sm text-[var(--ui-secondary)] mt-2">Все тесты пройдены — можно сформировать портрет личности.</p>
                  <button onClick={makePortrait} disabled={isGeneratingPortrait} className="ui-button ui-button--primary mt-4">
                    <Wand2 size={20} /> {isGeneratingPortrait ? 'Портрет формируется…' : 'Сформировать портрет'}
                  </button>
                </div>
              ) : null}
          </div>
        ) : isSubmitting ? (
          <div className="flex-1 flex flex-col justify-center items-center text-center space-y-4">
            <LoaderCircle size={48} className="animate-spin" aria-hidden="true" />
            <p className="text-[var(--ui-text)] font-medium text-lg">Обработка результатов...</p>
          </div>
        ) : submitError ? (
          <div className="ui-card w-full max-w-md mx-auto" role="alert">
            <h3 className="text-lg font-semibold mb-3"><ClayText text="Ответы сохранены" /></h3>
            <p className="ui-secondary mb-5">{submitError}</p>
            <button type="button" onClick={() => submitAnswers(answers)} className="ui-button ui-button--primary">Повторить отправку</button>
          </div>
        ) : !isStarted ? (
          <div className="flex-1 flex flex-col max-w-md mx-auto w-full">
            {/* Обложка категории: тест начинается в том же пластилиновом мире, что и каталог */}
            {image && <ClayBanner id={`test-start-${test.id}`} kind="test" title={winter ? categoryName : test.name} description={details.description} image={image} />}
            <GuideIntro resume={index > 0} quick={!!quickQuestion} />
            <div className="mt-6 px-1">
              {details.description && <p className="text-base leading-[26px] mb-3">{details.description}</p>}
              {!quickQuestion && <p className="ui-secondary">Вопросов: {questions.length} · около {minutes} мин{index > 0 ? ` · отвечено ${index}` : ''}</p>}
              <p className="ui-muted mt-3">{questions.every(swipeOptions) ? 'Смахни карточку или нажми кнопку под ней.' : 'Выбери один вариант ответа под каждым вопросом.'}</p>
            </div>
            <div className="flex-1 min-h-6" />
            {quickQuestion && <button type="button" className="ui-button ui-button--primary mb-3"
              onClick={startQuick}>Ответить на один вопрос</button>}
            <button
              onClick={() => setIsStarted(true)}
              className={`ui-button ${quickQuestion ? 'ui-button--secondary' : 'ui-button--primary'}`}
            >
              {index > 0 ? 'Продолжить тест' : quickQuestion ? `Пройти весь тест · ${questions.length} вопросов` : 'Пройти тест'}
            </button>
            {!quickQuestion && bonusNote}
          </div>
        ) : (
          <div className="flex-1 flex flex-col max-w-md mx-auto w-full relative">
            {swipe && showTutorial && index === 0 && (
              <p className="flex items-center justify-center gap-2 text-sm text-[var(--ui-secondary)] mb-1">
                <ArrowLeft size={16} /> {swipe.left.name} · смахни карточку · {swipe.right.name} <ArrowRight size={16} />
              </p>
            )}
            <div className="relative flex-1 flex flex-col w-full min-h-[340px]">
              {/* Следующая карточка — под текущей */}
              {index + 1 < questions.length && <div className="test-question-back absolute inset-x-1 top-0 bottom-4 rounded-3xl" aria-hidden="true" />}

              <div
                key={index}
                onTouchStart={swipe ? handleTouchStart : undefined}
                onTouchMove={swipe ? handleTouchMove : undefined}
                onTouchEnd={swipe ? handleTouchEnd : undefined}
                className={`test-question-card ${illustration ? 'test-question-card--illustrated' : ''} relative m-2 flex-1 rounded-3xl flex flex-col items-center justify-center text-center overflow-hidden ${swipe ? 'cursor-grab active:cursor-grabbing select-none' : ''}
                  ${isDragging ? 'transition-none' : 'transition-all duration-500 ease-out'}
                  ${swipe && showTutorial && index === 0 && !isDragging && !swipingOut ? 'animate-swipe-hint' : ''}
                  ${swipingOut === 'right' ? 'translate-x-[150%] rotate-[10deg] opacity-0' : ''}
                  ${swipingOut === 'left' ? '-translate-x-[150%] -rotate-[10deg] opacity-0' : ''}
                `}
                style={{
                  '--question-art-top': categoryStyle?.frame?.topInset || '0%',
                  '--question-art-bottom': categoryStyle?.frame?.bottomInset || '0%',
                  ...((!swipingOut && isDragging) ? { transform: `translateX(${dragOffset}px) rotate(${dragOffset * 0.05}deg)` } : {}),
                }}
              >
                {!winter && !illustration && categoryStyle?.frame && <div className="test-question-card__frame" aria-hidden="true">
                  <img className="test-question-card__edge test-question-card__edge--top" src={categoryStyle.frame.top} alt="" draggable="false" />
                  <img className="test-question-card__edge test-question-card__edge--bottom" src={categoryStyle.frame.bottom} alt="" draggable="false" />
                </div>}
                {winter && !illustration && <div className="winter-question-art" aria-hidden="true" />}
                {/* Подсветка направления свайпа */}
                <div
                  className="absolute inset-0 bg-[var(--ui-text)] transition-opacity duration-200"
                  style={{ opacity: Math.min(Math.abs(dragOffset) / 300, 0.08) }}
                />

                <div className="test-question-card__content flex-1 flex flex-col justify-center w-full relative z-10 pointer-events-auto px-2">
                  <div className="flex items-center min-h-full">
                    <h4 className="text-[22px] leading-[30px] sm:text-[26px] sm:leading-[34px] font-bold text-[var(--ui-text)] mx-auto w-full max-h-full text-balance">
                      {questions[index]?.name || 'Вопрос загружается...'}
                    </h4>
                  </div>
                </div>

                {illustration && <div className="test-question-card__illustration" aria-hidden="true">
                  <img src={illustration} alt="" draggable="false" decoding="async" fetchPriority="high" />
                </div>}

                {/* Какой ответ выбирается свайпом — одинаковыми метками, без оценки цветом */}
                <span className="absolute top-6 left-6 bg-[var(--ui-text)] text-rose-950 font-bold text-base px-4 py-1.5 rounded-full pointer-events-none transition-opacity duration-200" style={{ opacity: dragOffset > 30 ? Math.min(dragOffset / 100, 1) : 0 }}>
                  {swipe?.right.name}
                </span>
                <span className="absolute top-6 right-6 bg-[var(--ui-text)] text-rose-950 font-bold text-base px-4 py-1.5 rounded-full pointer-events-none transition-opacity duration-200" style={{ opacity: dragOffset < -30 ? Math.min(-dragOffset / 100, 1) : 0 }}>
                  {swipe?.left.name}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {isAnswering && (
        <div className="relative z-20 shrink-0 w-full max-w-md mx-auto px-4 pb-4">
          {answerBonusGain > 0 && (
            <div className="test-answer-bonus" aria-hidden="true">
              <ClayText text={`+${answerBonusGain}`} />
              <BalanceLeaf size={18} />
            </div>
          )}
          {swipe ? (
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => triggerSwipe('left')} className="ui-button ui-button--outline min-h-14!">
                <ArrowLeft size={20} /> {swipe.left.name}
              </button>
              <button type="button" onClick={() => triggerSwipe('right')} className="ui-button ui-button--outline min-h-14!">
                {swipe.right.name} <ArrowRight size={20} />
              </button>
            </div>
          ) : (
            <div key={index} className="grid gap-2 max-h-[40dvh] overflow-y-auto">
              {questions[index].answers.map(answer => (
                <button key={answer.id} type="button" onClick={() => handleAnswerClick(answer.id)}
                  className="ui-button ui-button--outline h-auto! min-h-12 whitespace-normal! wrap-anywhere">
                  {answer.name}
                </button>
              ))}
            </div>
          )}
          {bonus && (
            <div className="mt-2 text-center">
              <p className="ui-secondary" role="status">
                {bonus.amount === 0 ? 'Ответы учтём в следующем тесте' : <>
                  {bonus.first_test ? bonusTitle : 'Бонус за ответы'} ·{' '}
                  <strong className="tabular-nums text-[var(--ui-gold)]">
                    {bonus.first_test ? `+${formatLeaves(bonus.amount)}` : `${answerBonusEarned}/${formatLeaves(bonus.amount)}`}
                  </strong>
                </>}
              </p>
            </div>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
