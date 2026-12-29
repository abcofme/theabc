import { useRef, useState } from 'react';
import { Settings } from 'lucide-react';
import { ArrowRight, BalanceLeaf, Check, ChevronDown, ChevronUp, PenLine } from '../../components/ClayIcon';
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
import './intro-home.css';

const captions = ['Самооценка и выбор', 'Общение и близкие', 'Силы и отдых', 'Дело и призвание'];

function Milestones({ profile }) {
  const { first_answer_at, has_step, has_outcome, has_report } = profile.intro;
  const items = [
    ['Пройти первый тест', profile.passed_tests > 0],
    ['Получить ответ дневника', first_answer_at],
    ['Выбрать маленький шаг', has_step],
    ['Отметить, как всё прошло', has_outcome],
    ['Получить первый отчёт', has_report],
  ];
  return <details className="intro-progress ui-card">
    <summary>
      <span className="flex items-center justify-between gap-2">
        <ClayText text="Знакомство с собой" />
        <span className="text-sm font-bold">{items.filter(([, done]) => done).length} из {items.length}</span>
        <ChevronDown size={16} />
      </span>
      <span className="intro-segments" aria-hidden="true">{items.map(([name, done]) =>
        <i key={name} data-done={!!done} />)}</span>
    </summary>
    <ul>{items.map(([name, done]) => <li key={name}>
      {done ? <Check size={18} aria-label="Готово" /> : <span aria-hidden="true" />}{name}
    </li>)}</ul>
  </details>;
}

export default function IntroHome({ header, menu, onSettings, active }) {
  const { profile, isPremium } = useProfile();
  const { today, logo } = useTheme();
  const { navigate, openBilling } = useAppNav();
  const user = currentUser();
  const key = 'azbuka-test-intro-' + user.id;
  const [skipped, setSkipped] = useState(() => {
    try { return localStorage.getItem(key) === 'skip'; } catch { return false; }
  });
  const [topic, setTopic] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const root = useRef(null);
  const topics = useRef(null);
  const next = nextTestStep(user.id, profile.categories.flatMap(c => c.tests));
  const stage = introStage(profile, today, skipped, next.progress);
  const full = stage === 'active' || skipped;
  const picking = stage === 'new' || stage === 'saved';
  const pending = profile.intro.pending_step;
  const compose = () => navigate({ tab: 'diary', date: today, compose: true });
  const toggleIntro = () => {
    try {
      if (skipped) localStorage.removeItem(key);
      else localStorage.setItem(key, 'skip');
    } catch { /* Выбор останется до закрытия страницы. */ }
    setSkipped(!skipped);
    setExpanded(false);
    root.current.closest('.app-main')?.scrollTo({ top: 0 });
  };
  const prompts = {
    new: ['welcome', 'Привет! Я твой дневник', 'Расскажи, что волнует тебя сейчас. Вместе заметим, куда уходят силы.'],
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
        : [picking ? 'Выговориться' : 'Рассказать о своём дне', compose];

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
    {!skipped && <>
      <div className="intro-greeting">
        <DiaryMascot key={book} initial={book} active={active && topic === null} />
        <div><ClayText as={full ? 'h2' : 'h1'} text={title} /><p>{body}</p></div>
      </div>
      <button className="ui-button ui-button--primary intro-action" type="button" onClick={action[1]}>
        {picking && <PenLine size={20} />}{action[0]} <ArrowRight size={18} />
      </button>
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
      {!full && !picking && <Milestones profile={profile} />}
    </>}
    {full && menu}
    {skipped && <button type="button" className="ui-button ui-button--quiet" onClick={toggleIntro}>
      Вернуть знакомство
    </button>}
    <IntroStory onStart={() => {
      if (!topics.current) return action[1]();
      // Прокручиваем только профиль, чтобы в WebKit не сдвигалась шапка приложения.
      const top = topics.current.getBoundingClientRect().top - root.current.getBoundingClientRect().top;
      root.current.closest('.app-main')?.scrollTo({ top: top - 12 });
      topics.current.focus({ preventScroll: true });
    }} />
    {stage === 'new' && <p className="intro-benefit">Вернись завтра и сравни, как прошли два дня. С Premium ответы дневника и отчёты доступны без ограничений.</p>}
    {!full && <button type="button" className="ui-button ui-button--quiet" onClick={toggleIntro}>
      Пропустить знакомство
    </button>}
    {active && topic !== null && <TestPicker initialTopic={topic} onClose={() => setTopic(null)} />}
  </div>;
}
