import { useState, useEffect, useRef } from 'react';
import { Flame } from 'lucide-react';
import { ArrowRight, ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { isGuest } from '../../utils/platform';
import { lazyScreen } from '../../components/lazyScreen';
import TestPicker from '../diary/TestPicker';
import DiaryTopicBanner from '../tests/DiaryTopicBanner';
import IntroStory from '../profile/IntroStory';
import { Pause, Tracker, Morning, Say, Choice, Method } from './Pause';
import { Levels, Steps } from './JournalPath';
import './path.css';

const Lab = lazyScreen(() => import('./Lab'));
const Pond = lazyScreen(() => import('./pond/Pond'));
const Yarn = lazyScreen(() => import('./yarn/Yarn'));
const Island = lazyScreen(() => import('./island/Island'));

const checklist = [
  ['Мой путь', 'От первой мысли до личного отчёта', 'home'],
  ['Огонёк недели', 'Общая шкала и пять видов отчётов', 'week'],
  ['Задание из ответа', 'Принять шаг, попробовать и зажечь звезду', 'quest'],
  ['Карты дневника', 'Вопросы, совпадения и поиск связей с ИИ', 'cards'],
  ['Мои пять уровней', 'От теста до первого отчёта', 'levels'],
  ['Друзья и сообщество', 'Карточки, чат, бесплатная встреча и помощь', 'friends'],
  ['Маленькие шаги', 'Выбрать действие и заметить перемену', 'steps'],
  ['Для кого Азбука', 'Интересы, примеры чтения и предложения', 'audience'],
  ['О чём думаешь?', '4 темы, 5 вопросов и выбор из 20 тестов', 'picker'],
  ['Что спросить у дневника?', 'Четыре вопроса по результату теста', 'questions'],
  ['Выговориться', 'Распутать шесть узлов и вышить сердце или разобрать день у костра', 'yarn'],
  ['Три месяца с Аней', 'История с примерами настоящих функций', 'story'],
  ['Сон и состояние', 'Вечер, утро и сравнение по дням', 'night'],
  ['Что беспокоит', 'Стресс, сон, усталость и мысли', 'method'],
  ['Подарить Premium', 'Четыре срока и персональная открытка', 'gifts'],
  ['Мои ценности', 'Приоритеты в разных ситуациях', 'values'],
  ['Сравнить мои шаги', 'Как менялось состояние после разных действий', 'compare'],
  ['Цена и пробный период', 'Конкуренты, расчёт и примерка Premium', 'pricing'],
];
const titles = Object.fromEntries([...checklist.map(([name,, id]) => [id, name]),
  ['island', 'Выговориться'], ['plan', 'Все 18 пунктов'], ['track', 'Сон и состояние'], ['morning', 'Доброе утро'], ['night', 'Перед сном'],
  ['pause', 'Разгрузить голову'], ['pond', 'Пруд с лягушонком'], ['review', 'Разбор продукта'],
  ['levels', 'Глубина знакомства'], ['questions', 'После теста'], ['quest', 'Задание от огонька']]);

function Questions({ open, close, go, today }) {
  const { profile } = useProfile();
  const ready = profile.categories.flatMap(c => c.tests).filter(t => t.passed && t.diary_questions?.length);
  const [id, select] = useState(ready[0]?.id);
  const test = ready.find(t => t.id === id);
  return <>
    {ready.length > 1 && <select aria-label="Пройденный тест" className="ui-input" value={id} onChange={e => select(Number(e.target.value))}>
      {ready.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
    </select>}
    {test ? <>
      <Say title="Выбери один вопрос"><p>{test.name}</p></Say>
      <DiaryTopicBanner testId={test.id} questions={test.diary_questions} onClose={close} />
    </> : <>
      <Say title="Пример Ани"><p>Тест о помощи другим. Аня часто меняет свои планы, когда её просят помочь.</p></Say>
      {['Когда моё «да» стоит мне сил?', 'Как мне удаётся отстоять своё время?', 'Какая помощь приносит мне радость?', 'На что я хочу потратить свои силы?'].map(question =>
        <button key={question} className="pause-option" onClick={() => go({ tab:'diary', date:today, card:'example-' + question, question, compose:true })}>{question}<ChevronRight size={16} /></button>)}
      <p className="ui-secondary">Вопрос откроет твой дневник. Персональные вопросы появятся после теста.</p>
    </>}
    <button className="ui-button ui-button--primary" onClick={() => open('picker')}>Подобрать тест</button>
  </>;
}

export default function PathSheet({ initial, close }) {
  const { today } = useTheme();
  const { profile } = useProfile();
  const { navigate, openBilling, openPath } = useAppNav();
  const [stack, set] = useState([['levels', 'yarn', 'island', 'pond', 'pause', 'night', 'track', 'morning', 'steps',
    'quest', 'questions', 'story', 'review', 'audience', 'pricing', 'method', 'picker'].includes(initial) ? initial : 'plan']);
  const [topic, pick] = useState(undefined);
  const page = stack.at(-1);
  const go = target => { close(); navigate(target); };
  const open = key => {
    if (key === 'home') return openPath('journey');
    if (key === 'compare') return go({ tab:'reports', showSteps:true });
    if (key === 'diary') return go({ tab: 'diary', compose: true, date: today });
    if (key === 'friends') return go({ tab: 'profile', section: 'compatibility' });
    if (['reports', 'values'].includes(key)) return go({ tab: 'profile', section: 'reports', type: key === 'values' ? 'values' : null });
    if (['cards', 'week', 'links', 'sample'].includes(key)) return go({ tab: 'diary', date: today, weekPage: key });
    if (key === 'gifts' || key === 'billing') { close(); return openBilling(key); }
    if (key === 'picker') { pick(null); return; }
    set(s => s.includes(key) ? s.slice(0, s.indexOf(key) + 1) : [...s, key]);
  };
  const back = () => stack.length > 1 ? set(stack.slice(0, -1)) : close();
  const props = { today, go, close, open, choose: pick };
  const list = useRef(null);
  const scroll = useRef(0);
  useEffect(() => {
    const pane = list.current?.closest('.overflow-y-auto');
    if (pane && page === 'plan') pane.scrollTop = scroll.current;
  }, [page]);
  return <Page key={page} title={titles[page]} onBack={back}>
    <div className="path-screen" ref={list}>
      {page === 'plan' && <>
        <p className="ui-secondary">{isGuest()
          ? 'Гостевой профиль доступен 24 часа. Используй вымышленные ситуации. Ответы дневника и Огонька, отчёты и покупки показаны на примерах.'
          : 'Тестовая версия. Для проверки используй вымышленные ситуации. ИИ ищет связи у огонька. Ответы дневника и платёжные операции показаны на примерах.'}</p>
        <div className="path-list">{checklist.map(([name, label, id], i) =>
          <button key={id} onClick={() => { scroll.current = list.current.closest('.overflow-y-auto').scrollTop; open(id); }}>
            <b>{i < 16 ? i + 1 : i + 2}</b><span>{name}<small>{label}</small></span><ChevronRight size={17} />
          </button>)}</div>
        <button className="ui-button ui-button--primary" onClick={() => open('diary')}>Открыть диалог <ArrowRight size={18} /></button>
        <button className="ui-button ui-button--secondary" onClick={() => open('review')}>Разбор продукта</button>
      </>}
      {page === 'pond' && <Pond today={today} go={go} back={back} />}
      {page === 'yarn' && <Yarn key={today} today={today} back={back} onContinue={() => open('home')}>
        <button type="button" className="yarn-pill" onClick={() => open('island')}>
          <Flame size={18} fill="#ffb452" color="#ff8d48" />У костра<ChevronRight size={15} />
        </button>
      </Yarn>}
      {page === 'island' && <Island key={today} today={today} back={back} onContinue={() => open('home')} />}
      {['pause','night'].includes(page) && <Pause night={page === 'night'} {...props} />}
      {page === 'track' && <Tracker {...props} />}
      {page === 'morning' && <Morning {...props} />}
      {page === 'levels' && <Levels {...props} />}
      {page === 'questions' && <Questions {...props} />}
      {['quest','steps'].includes(page) && <Steps quest={page === 'quest'} pending={profile.intro.pending_step} {...props} />}
      {page === 'story' && <div className="intro-home"><IntroStory onStart={() => open('home')} /></div>}
      {page === 'method' && <>
        <Say title="Пара минут для себя"><p>Выбери то, что мешает больше всего. Посмотрим, какое действие доступно сегодня.</p></Say>
        <div className="ui-card pause-card"><h3>С чего начать</h3>
          <p>Стресс и выгорание · заметь, что отнимает силы. Отложи одно дело и сравни своё состояние.</p>
          <p>Бессонница · оставь одну мысль до утра. Утром отметь сон и ясность.</p>
          <p>Негативные мысли · отдели факты от догадки и подбери другую формулировку.</p>
        </div>
        <button className="ui-button ui-button--primary" onClick={() => open('yarn')}>Выговориться</button>
        <button className="ui-button ui-button--secondary" onClick={() => open('night')}>Подготовиться ко сну</button>
        <Method />
      </>}
      {page === 'picker' && <Choice choose={pick} />}
      {['audience','review','pricing'].includes(page) && <Lab page={page} {...props} />}
    </div>
    {topic !== undefined && <TestPicker initialTopic={topic} onClose={close}
      onBack={() => pick(undefined)} />}
  </Page>;
}
