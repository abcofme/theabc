import { useEffect, useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { ArrowRight, BalanceLeaf, ChevronDown, ChevronUp, PenLine } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { currentUser } from '../../utils/platform';
import { nextTestStep } from '../tests/testProgress';
import { themes } from '../diary/picker';
import { illustrations } from '../diary/topicArt';
import { formatLeaves } from '../diary/utils';
import TestPicker from '../diary/TestPicker';
import ProfileArt from './ProfileArt';
import IntroStory from './IntroStory';
import { introStage } from './introStage';
import DiaryMascot from './DiaryMascot';
import night from '../../assets/intro/diary-night.webp';
import { readDemoAccess, trialDays } from '../billing/previewPlans';
import useJourney from '../path/useJourney';
import './intro-home.css';

const captions = ['Самооценка и выбор', 'Общение и близкие', 'Силы и отдых', 'Дело и призвание'];

export default function IntroHome({ header, menu, onSettings, active, resetId }) {
  const { profile, isPremium } = useProfile();
  const { today, logo } = useTheme();
  const { navigate, openBilling, openPath } = useAppNav();
  const user = currentUser();
  const key = 'azbuka-test-intro-' + user.id;
  const [skipped, setSkipped] = useState(() => {
    try { return localStorage.getItem(key) === 'skip'; } catch { return false; }
  });
  const [previewId, preview] = useState(null);
  const showingIntro = resetId != null && previewId !== resetId;
  const [access, updateAccess] = useState(() => readDemoAccess(user.id));
  const { task, log, after } = useJourney();
  useEffect(() => {
    const update = () => updateAccess(readDemoAccess(user.id));
    window.addEventListener('preview-access', update);
    window.addEventListener('focus', update);
    return () => {
      window.removeEventListener('preview-access', update);
      window.removeEventListener('focus', update);
    };
  }, [user.id]);
  const [topic, setTopic] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const root = useRef(null);
  const topics = useRef(null);
  const next = nextTestStep(user.id, profile.categories.flatMap(c => c.tests));
  const stage = showingIntro ? 'new' : introStage(profile, today, skipped, next.progress);
  const full = stage === 'active' || stage === 'skipped';
  const [unloadedPreview, setUnloadedPreview] = useState(null);
  useEffect(() => {
    if (!showingIntro) return;
    const finish = () => setUnloadedPreview(resetId);
    window.addEventListener('pause-finished', finish);
    return () => window.removeEventListener('pause-finished', finish);
  }, [showingIntro, resetId]);
  const firstVisit = stage === 'new' && (showingIntro ? unloadedPreview !== resetId : !after);
  const picking = (stage === 'new' && !firstVisit) || stage === 'saved';
  const pending = !showingIntro && profile.intro.pending_step;
  const compose = () => navigate({ tab: 'diary', date: today, compose: true });
  const toggleIntro = () => {
    if (showingIntro) { preview(resetId); return; }
    try {
      if (skipped) localStorage.removeItem(key);
      else localStorage.setItem(key, 'skip');
    } catch { /* Выбор останется до закрытия страницы. */ }
    setSkipped(!skipped);
    setExpanded(false);
    root.current.closest('.app-main')?.scrollTo({ top: 0 });
  };
  const prompts = {
    new: firstVisit
      ? ['welcome', 'Привет! Я твой дневник', 'Выговорись за пару минут. Сравним напряжение до и после, выберем один шаг на сегодня.']
      : ['wink', 'Что хочется понять?', 'Первая отметка есть. Давай найдём тест по тому, что волнует именно сейчас.'],
    saved: ['wink', 'Запись сохранена', 'Пройди первый тест. Потом можно вернуться к записи и попросить меня о разборе.'],
    resume: ['curious', 'Продолжим тест?', 'Твои ответы сохранены на этом устройстве. После теста я смогу ответить на запись.'],
    tested: ['wink', user.first_name + ', мы уже знакомы!', 'Расскажи о ситуации из жизни. Посмотрим, как в ней проявляется то, что показал тест.'],
    answered: ['joy', 'Как у тебя дела?', 'Запиши, что изменилось после нашего разговора. Из таких наблюдений складывается твой отчёт.'],
    active: ['welcome', 'Как проходит день?', 'Что сегодня прибавило тебе сил, а что забрало?'],
    pending: ['curious', 'Как прошёл шаг?', 'Отметь, что изменилось. Я сохраню это вместе с записью.'],
  };
  const [book, title, body] = prompts[pending ? 'pending' : stage] || [];
  const action = pending
    ? ['Отметить результат', () => navigate({ tab: 'diary', date: today, checkStep: true })]
    : stage === 'resume'
      ? ['Продолжить тест', () => navigate({ tab: 'tests', testId: next.test.id, resume: true })]
      : stage === 'tested' && profile.intro.has_entry
        ? ['Вернуться к записям', () => navigate({ tab: 'diary' })]
        : firstVisit ? ['Разгрузить голову', () => openPath('pause')]
        : ['Рассказать о своём дне', compose];

  return <div className="intro-home" ref={root}>
    {full ? header : <header className="intro-account">
      <button type="button" className="intro-person" onClick={() => setExpanded(!expanded)}
        aria-label="Меню профиля" aria-expanded={expanded}>
        <img src={logo} alt="" width="34" height="34" /><strong className="truncate">{user.first_name}</strong>
        {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      <button type="button" className="intro-wallet" onClick={openBilling}>
        <BalanceLeaf size={17} />{isPremium ? 'Premium' : formatLeaves(profile.balance)}
      </button>
      <button type="button" aria-label="Настройки" className="ui-icon-button" onClick={onSettings}>
        <Settings size={22} />
      </button>
    </header>}

    {!full && expanded && menu}
    {stage !== 'skipped' && <>
      <div className="intro-greeting">
        <DiaryMascot key={book} initial={book} active={active && topic === null} />
        <div><ClayText as={full ? 'h2' : 'h1'} text={title} /><p>{body}</p></div>
      </div>
      {!picking && <button className="ui-button ui-button--primary intro-action" type="button" onClick={action[1]}>
        {firstVisit && <PenLine size={20} />}{action[0]} <ArrowRight size={18} />
      </button>}
    </>}
    {firstVisit && <p className="intro-why">Завтра сравним два дня. В Premium отчёты покажут, что чаще всего возвращает тебе силы.</p>}
    {full && menu}
    {picking && <section className="intro-topics" ref={topics} tabIndex={-1} aria-label="Подбор теста">
        <ClayText as="h2" text="О чём думаешь?" />
        <p>Подберу бесплатный тест за 5 вопросов.</p>
        <div className="intro-grid">
          {themes.map(({ name }, i) => <button type="button" className="intro-choice ui-card"
            key={name} onClick={() => setTopic(i)} aria-label={name}>
            <ProfileArt name={illustrations[i]} className="intro-art" />
            <ClayText text={name} /><small>{captions[i]}</small>
          </button>)}
        </div>
      </section>}

    <IntroStory onStart={() => {
      if (!topics.current) return action[1]();
      // Прокручиваем только профиль, чтобы в WebKit не сдвигалась шапка приложения.
      const top = topics.current.getBoundingClientRect().top - root.current.getBoundingClientRect().top;
      root.current.closest('.app-main')?.scrollTo({ top: top - 12 });
      topics.current.focus({ preventScroll: true });
    }} />
    <div className="intro-routines">
      <button type="button" onClick={() => openPath('night')}>
        <img src={night} alt="" />Перед сном</button>
      <button type="button" onClick={() => openPath('track')}>Мои отметки
        <small>{log?.[today]?.sleep ? 'Сон · ' + log[today].sleep + ' из 5' : 'Сон и состояние'}</small></button>
    </div>
    <div className="intro-paths">
      <button type="button" onClick={() => openPath('levels')}>Мои 5 уровней</button>
      <button type="button" onClick={() => openPath('steps')}>{task && !task.outcome ? 'Как прошёл шаг?' : 'Маленький шаг'}</button>
      {!firstVisit && <button type="button" onClick={() => openPath('pause')}>Выговориться</button>}
      <button type="button" onClick={() => openPath('method')}>Как это работает</button>
    </div>
    <button className="intro-benefit" type="button" onClick={openBilling}>
      {access ? access.title + ' · Пример в макете' : 'Завтра сравни два дня. С Premium можно получать ответы и отчёты без листиков.'}
      <b>{access ? 'Открыть подписку' : 'Попробовать ' + trialDays + ' день бесплатно'} ›</b>
    </button>
    {stage === 'skipped' && <button type="button" className="ui-button ui-button--quiet" onClick={toggleIntro}>
      Вернуть знакомство
    </button>}
    {!full && <button type="button" className="ui-button ui-button--quiet" onClick={toggleIntro}>
      {showingIntro ? 'Вернуться к моему профилю' : 'Пропустить знакомство'}
    </button>}
    {active && topic !== null && <TestPicker initialTopic={topic} onClose={() => setTopic(null)} />}
  </div>;
}
