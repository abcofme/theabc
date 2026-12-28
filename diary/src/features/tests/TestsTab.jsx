import { WinterBrand } from '../winter/WinterDecor';
import { useState, useEffect, useCallback } from 'react';
import { Check, ChevronRight, RefreshCw } from '../../components/ClayIcon';
import ClayBanner from '../../components/ClayBanner';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import { lazyScreen } from '../../components/lazyScreen';
import ResultContent from '../../components/ResultContent';
import PortraitProgress from './PortraitProgress';
import NextTestBanner from './NextTestBanner';
import { categoryBanners } from './categoryBanners';
import { readTestProgress, clearTestProgress, nextTestStep } from './testProgress';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav, useErrorHandler } from '../../navigation/appNav';
import DiaryTopicBanner from './DiaryTopicBanner';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { useGuide } from '../guide/context';
import { GuideStep } from '../guide/Guide';

const WebApp = window.Telegram.WebApp;
const TestRunner = lazyScreen(() => import('./TestRunner'));

export default function TestsTab({ request }) {
  const { profile, refreshProfile } = useProfile();
  const guide = useGuide();
  const { winter, today } = useTheme();
  const { navigate } = useAppNav();
  const ownerId = currentUser()?.id;
  const handleError = useErrorHandler();
  const [openCategory, setOpenCategory] = useState(null);
  const [selectedResult, setSelectedResult] = useState(null);
  const [runner, setRunner] = useState(null);
  const runningTest = runner?.test;
  const [handledRequest, setHandledRequest] = useState(null);
  const [, updateProgress] = useState(0);
  const categories = profile?.categories || [];
  useEffect(() => {
    const update = () => updateProgress(value => value + 1);
    window.addEventListener('test-progress:changed', update);
    return () => window.removeEventListener('test-progress:changed', update);
  }, []);
  if (request && request.id !== handledRequest && profile) {
    setHandledRequest(request.id);
    if (request.testId) {
      const category = categories.find(c => c.tests.some(t => t.id === request.testId));
      const test = category?.tests.find(t => t.id === request.testId);
      if (test) {
        setOpenCategory(category.id);
        setSelectedResult(test.passed ? test : null);
        setRunner(test.passed ? null : { test, resume: request.resume });
      }
    } else if (request.category) {
      setOpenCategory(categories.find(c => c.name === request.category || c.id === request.category)?.id || null);
    }
  }
  const requestedCategoryId = categories.find(category => category.name === request?.category || category.id === request?.category)?.id;
  useEffect(() => {
    if (request?.category && requestedCategoryId) document.getElementById(`test-category-panel-${requestedCategoryId}`)?.parentElement?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [request?.id, request?.category, requestedCategoryId]);
  const runningCategory = runningTest && categories.find(c => c.tests.some(t => t.id === runningTest.id))?.name.trim();
  const { test: nextTest, progress } = nextTestStep(ownerId, categories.flatMap(c => c.tests));
  const openTest = (test, resume = false) => {
    if (test.passed) { setSelectedResult(test); WebApp.HapticFeedback?.selectionChanged(); }
    else { WebApp.HapticFeedback?.impactOccurred('light'); setRunner({ test, resume }); }
  };
  const closeTest = useCallback(() => setRunner(null), []);
  const retake = () => {
    const test = selectedResult;
    WebApp.showConfirm('Пройти тест заново? Текущий результат удалится. Если портрет уже сформирован, его можно будет обновить.', async confirmed => {
      if (!confirmed) return;
      try {
        await api(`/api/tests/${test.id}/progress`, { method: 'DELETE' });
        clearTestProgress(ownerId, test.id);
        setSelectedResult(null);
        refreshProfile();
        setRunner({ test: { ...test, passed: false } });
      } catch (err) { handleError(err, 'Не удалось сбросить результат теста'); }
    });
  };
  return (
    <div className="app-screen ui-stack" lang="ru">
      <header className="progress-header">
        <div>
          {winter && <WinterBrand />}
          <h1 className="screen-title"><ClayText text="Тесты" /></h1>
        </div>
        <PortraitProgress disabled={!!guide} />
      </header>
      {categories.length === 0 ? <p className="ui-secondary py-8">Нет доступных тестов.</p> : <>
        {guide && !runningTest && !selectedResult && <GuideStep />}
        {guide ? null : !profile.passed_tests && !profile.portrait && !progress ? (
          <p className="text-base leading-6 text-pretty px-1">
            Выбери, что тебя сейчас волнует. Все тесты бесплатны. Уже после первого дневник сможет ответить на твою запись.
          </p>
        ) : nextTest && (
          <NextTestBanner name={nextTest.name} progress={progress} onOpen={() => openTest(nextTest, Boolean(progress))} />
        )}
        <div inert={!!guide} className={`flex flex-col gap-4${guide ? ' guide-locked' : ''}`}>
          {categories.map(cat => {
            const banner = categoryBanners[cat.name.trim()];
            const isOpen = !guide && openCategory === cat.id;
            const passed = cat.tests.filter(test => test.passed).length;
            const toggle = () => setOpenCategory(isOpen ? null : cat.id);
            return <section key={cat.id} className={banner ? 'clay-group' : undefined}>
              {banner ? (
                <ClayBanner
                  id={`test-category-${cat.id}`}
                  kind="test"
                  title={cat.name}
                  image={banner.image}
                  question={banner.question}
                  description={banner.description}
                  expanded={isOpen}
                  onClick={toggle}
                  controlsId={`test-category-panel-${cat.id}`}
                  badge={cat.tests.length ? `Пройдено ${passed} из ${cat.tests.length}` : undefined}
                  badgeAccent={cat.tests.length > 0 && passed === cat.tests.length}
                  chevron
                />
              ) : (
                <button type="button" onClick={toggle} aria-expanded={isOpen} aria-controls={`test-category-panel-${cat.id}`} id={`clay-banner-title-test-category-${cat.id}`} className="ui-card w-full flex items-center justify-between gap-3 text-left">
                  <span className="text-lg min-w-0"><ClayText text={cat.name} /></span>
                  <span className="ui-muted">{passed}/{cat.tests.length}</span>
                </button>
              )}
              <div id={`test-category-panel-${cat.id}`} role="region" aria-labelledby={`clay-banner-title-test-category-${cat.id}`} hidden={!isOpen}>
                {isOpen && <div className={banner ? 'clay-group__body' : 'px-1 pt-2'}>
                  {cat.tests.length === 0 ? <p className="ui-secondary py-4">В этой категории пока нет тестов.</p> : cat.tests.map(test => {
                    const saved = readTestProgress(ownerId, test.id);
                    return <button type="button" key={test.id} onClick={() => openTest(test)} className="ui-row">
                      <span className="flex-1 min-w-0"><span className="font-medium leading-6 block">{test.name}</span>{!test.passed && saved.index > 0 && <span className="ui-muted block mt-1">{saved.total ? `Пройдено ${saved.index} из ${saved.total} вопросов` : 'Есть сохраненный прогресс'}</span>}</span>
                      <span className="flex items-center gap-1 text-sm font-semibold shrink-0">{test.passed ? <><Check size={20} className="text-[var(--ui-sage)]" /> Результат</> : <>{saved.index > 0 ? 'Продолжить' : 'Пройти'}<ChevronRight size={20} /></>}</span>
                    </button>;
                  })}
                </div>}
              </div>
            </section>;
          })}
        </div>
      </>}
      {selectedResult && <Page title={selectedResult.name} onBack={() => setSelectedResult(null)}>
        {!guide && <DiaryTopicBanner testId={selectedResult.id} questions={selectedResult.diary_questions} onOpen={question => {
          setSelectedResult(null);
          navigate({ tab: 'diary', date: today, question, focus: { test_id: selectedResult.id, question } });
        }} />}
        {guide && <div className="mb-5"><GuideStep resultId={selectedResult.id} onLeave={() => setSelectedResult(null)} /></div>}
        <ResultContent content={selectedResult.result_text || 'Нет детального описания результата.'} titles={[selectedResult.name, 'Результат']} contents={false} variant="document" clayHeadings testResult />
        {!guide && <div className="flex flex-col gap-3 mt-6">
        {nextTest && <button type="button" onClick={() => { setSelectedResult(null); openTest(nextTest); }} className="ui-button ui-button--primary">Продолжить тесты</button>}
        <button type="button" onClick={retake} className="ui-button test-retake-button"><RefreshCw size={24} className="clay-icon--dark" /> Пройти тест заново</button>
        </div>}
      </Page>}
      {runningTest && <TestRunner key={runningTest.id} ownerId={ownerId} test={runningTest} resume={runner.resume} categoryName={runningCategory} categoryStyle={categoryBanners[runningCategory]} onClose={closeTest} />}
    </div>
  );
}
