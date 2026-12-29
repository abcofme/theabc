import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { currentUser } from '../../utils/platform';
import { nextTestStep } from '../tests/testProgress';
import ClayText from '../../components/ClayText';
import ProfileTile from '../profile/ProfileTile';
import ProfileArt from '../profile/ProfileArt';
import NextTestBanner from '../tests/NextTestBanner';
import DiaryTopicBanner, { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import { Reflection } from './Reflection';
import { matchTests, subjects, themes, totalQuestions } from './picker';
import { illustrations } from './topicArt';

const ReplyStep = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./ReplyStep')) : null;

export default function TestPicker({ diary, onClose, onBack = onClose, initialTopic = null, checkFirst = true }) {
  const { profile } = useProfile();
  const { navigate } = useAppNav();
  const [topic, setTopic] = useState(initialTopic);
  const [history, setHistory] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [checking, setChecking] = useState(checkFirst && Boolean(diary?.pendingStep));
  const [finished, setFinished] = useState('');
  const top = useRef(null);
  const theme = themes[topic];
  const pending = checking && diary.pendingStep;
  const catalog = profile.categories.flatMap(c => c.tests);
  const { question, ranked, unclear } = theme ? matchTests(theme, history, catalog) : {};
  const best = ranked?.find(item => item.id === selectedId) ?? ranked?.[0];
  const choosing = !selectedId && (showAll || unclear);
  const showQuestions = best?.test.passed && !choosing;
  const progress = best && nextTestStep(currentUser()?.id, [best.test]).progress;
  const reasons = best?.reasons.filter(text => text !== subjects[best.id][1]);
  const matchedId = choosing ? null : best?.id;
  const goal = history.at(-1)?.question.options[history.at(-1)?.index]?.label;
  useEffect(() => {
    if (import.meta.env.BASE_URL !== '/test/' || !matchedId || !theme) return;
    let live = true;
    import('../path/journey').then(({ rememberMatch }) => {
      if (live) rememberMatch(theme.name, matchedId, goal || subjects[matchedId][1]);
    });
    return () => { live = false; };
  }, [theme, matchedId, goal]);
  const explanation = reasons?.length > 0 && (
    <div>
      <ClayText text="Что повлияло на выбор" />
      {reasons.slice(0, 2).map(text => <p className="ui-secondary mt-1" key={text}>«{text}»</p>)}
    </div>
  );

  useLayoutEffect(() => {
    top.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 });
  }, [history, topic, checking, showAll, selectedId]);

  const back = () => {
    if (pending) setChecking(false);
    else if (selectedId) setSelectedId(null);
    else if (showAll) setShowAll(false);
    else if (history.length) setHistory(history.slice(0, -1));
    else if (theme && initialTopic === null) setTopic(null);
    else onBack();
  };
  const open = id => {
    onClose();
    navigate({ tab: 'tests', testId: id, resume: true });
  };
  const answer = index => {
    window.Telegram.WebApp.HapticFeedback?.selectionChanged();
    setHistory([...history, { question, index }]);
  };

  const title = showQuestions ? subjects[best.id][0] : theme?.name ?? 'О чём думаешь?';
  if (ReplyStep && pending) return <Page title="Моё задание" onBack={onClose}>
    <div className="journey-picker">
      <Suspense fallback={<p role="status">Открываю задание…</p>}>
        <ReplyStep key={pending.id} entry={pending} diary={diary} showStep onFinished={onClose} />
      </Suspense>
      <button type="button" className="ui-button ui-button--quiet" onClick={onClose}>В дневник</button>
    </div>
  </Page>;
  return <Page title={pending ? 'Мой шаг' : title} onBack={back}>
    <div className="journey-picker" ref={top}>
      {pending ? <>
        <ClayText as="h3" text="Как всё прошло?" />
        <Reflection key={pending.id} entry={pending} diary={diary}
          onFinished={action => { setFinished(action); setChecking(false); }} />
        <button type="button" className="ui-button ui-button--quiet" onClick={() => setChecking(false)}>Подобрать тест</button>
      </> : !theme ? <>
        {finished === 'finish' && <p className="journey-step" role="status">Результат шага добавлен к записи.</p>}
        <p className="leading-6 text-pretty px-1">Выбери тему. Я задам пять коротких вопросов и подберу тест.</p>
        {themes.map((item, i) => <ProfileTile key={item.name} title={item.name} art={illustrations[i]}
          caption={illustrations[i].caption} onClick={() => setTopic(i)} />)}
        {diary?.pendingStep && <button type="button" className="ui-button ui-button--secondary"
          onClick={() => setChecking(true)}>Вернуться к шагу</button>}
        <button type="button" className="ui-button ui-button--quiet" onClick={onBack}>{diary ? 'В дневник' : 'Назад'}</button>
      </> : question ? <>
        <div className="flex items-center gap-3">
          <span className="text-[var(--ui-secondary)] font-semibold text-sm">Вопрос {history.length + 1} из {totalQuestions}</span>
          <div className="flex-1 h-2 bg-rose-900/50 rounded-full overflow-hidden clay-pressed" aria-hidden="true">
            <div className="h-full bg-[var(--ui-sage)] motion-safe:transition-all" style={{ width: (history.length + 1) / totalQuestions * 100 + '%' }} />
          </div>
        </div>
        <div className="ui-card journey-question" key={question.title} aria-live="polite">
          <ProfileArt name={illustrations[topic]} className="journey-figure" />
          <h3 className="text-[22px] leading-[1.3] font-bold text-balance">{question.title}</h3>
        </div>
        {question.options.map(({ label }, i) => <button type="button" key={label} onClick={() => answer(i)}
          className="ui-button ui-button--secondary">{label}</button>)}
        <button type="button" className="ui-button ui-button--quiet" onClick={() => answer(-1)}>Пока не знаю</button>
      </> : <>
        {!best ? <><p>В этой теме пока нет доступных тестов.</p>
          <button type="button" className="ui-button ui-button--secondary" onClick={() => { onClose(); navigate({ tab: 'tests' }); }}>Все тесты</button></>
          : choosing ? <>
            <ClayText as="h3" text={unclear ? 'Какая тема тебе ближе?' : 'Другие тесты по теме'} />
            {unclear && <p className="ui-secondary">Одного явного варианта нет. Выбери, с чего хочется начать.</p>}
            {ranked.map(({ id, test }) => <button key={id} type="button" className="journey-row clay-raised-sm" onClick={() => setSelectedId(id)}>
              <span><ClayText text={subjects[id][0]} /><small>{subjects[id][1]}{test.passed && ' · Тест пройден'}</small></span><ChevronRight size={17} />
            </button>)}
          </> : showQuestions ? <>
            <DiaryTopicBanner testId={best.id} questions={best.test.diary_questions} caption="Тест уже пройден" onClose={onClose} />
            {!selectedId && explanation}
          </> : <>
            <section className="ui-card journey-match">
              <div className="journey-say">
                <DiaryTopicArt testId={best.id} />
                <div>
                  <p className="ui-secondary">{selectedId ? 'Твой выбор' : 'Тебе может подойти'}</p>
                  <ClayText as="h3" text={subjects[best.id][0]} />
                </div>
              </div>
              <p>{subjects[best.id][1]}</p>
              {!selectedId && explanation}
            </section>
            <NextTestBanner name={best.test.name} label="Пройти тест" progress={progress} onOpen={() => open(best.id)} />
          </>}
        {!choosing && ranked.length > 1 && <button type="button" className="ui-button ui-button--quiet"
          onClick={() => { setSelectedId(null); setShowAll(!unclear); }}>Выбрать другой тест</button>}
      </>}
    </div>
  </Page>;
}
