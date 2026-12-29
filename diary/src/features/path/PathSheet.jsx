import { useState } from 'react';
import { Flame } from 'lucide-react';
import { ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { lazyScreen } from '../../components/lazyScreen';
import TestPicker from '../diary/TestPicker';
import DiaryTopicBanner from '../tests/DiaryTopicBanner';
import { Pause, Tracker, Morning, Say, Choice, Method } from './Pause';
import { Levels, Steps } from './JournalPath';
import './path.css';
import './PauseHistory.css';

const Pond = lazyScreen(() => import('./pond/Pond'));
const Yarn = lazyScreen(() => import('./yarn/Yarn'));
const Island = lazyScreen(() => import('./island/Island'));

const titles = {
  levels: 'Глубина знакомства', yarn: 'Выговориться', island: 'У костра', pond: 'Пруд с лягушонком',
  pause: 'Разгрузить голову', night: 'Перед сном', track: 'Сон и состояние', morning: 'Доброе утро',
  steps: 'Маленькие шаги', quest: 'Задание от огонька', questions: 'После теста', method: 'Что беспокоит',
  picker: 'О чём думаешь?',
};

function Questions({ open, close }) {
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
      <Say title="Начни с теста"><p>По его результатам ты сможешь выбрать вопрос для дневника.</p></Say>
    </>}
    <button className="ui-button ui-button--primary" onClick={() => open('picker')}>Подобрать тест</button>
  </>;
}

export default function PathSheet({ initial, close }) {
  const { today } = useTheme();
  const { profile } = useProfile();
  const { navigate, openBilling, openPath } = useAppNav();
  const [stack, set] = useState([Object.hasOwn(titles, initial) ? initial : 'levels']);
  const [topic, pick] = useState(undefined);
  const page = stack.at(-1);
  const go = target => { close(); navigate(target); };
  const open = key => {
    if (key === 'home') return openPath('journey');
    if (key === 'compare') return go({ tab:'reports', showSteps:true });
    if (key === 'diary') return go({ tab: 'diary', compose: true, date: today });
    if (key === 'friends') return go({ tab: 'profile', section: 'compatibility' });
    if (['reports', 'values'].includes(key)) return go({ tab: 'profile', section: 'reports', type: key === 'values' ? 'values' : null });
    if (['cards', 'week', 'links'].includes(key)) return go({ tab: 'diary', date: today, weekPage: key });
    if (key === 'billing') { close(); return openBilling(key); }
    if (key === 'picker') { pick(null); return; }
    set(s => s.includes(key) ? s.slice(0, s.indexOf(key) + 1) : [...s, key]);
  };
  const back = () => stack.length > 1 ? set(stack.slice(0, -1)) : close();
  const props = { today, go, close, open, choose: pick };
  return <Page key={page} title={titles[page]} onBack={back}>
    <div className="path-screen">
      {page === 'pond' && <Pond today={today} go={go} back={back} />}
      {page === 'yarn' && <Yarn key={today} today={today} back={back} onContinue={() => open('home')}>
        <button type="button" className="yarn-pill" onClick={() => open('island')}>
          <Flame size={18} fill="#ffb452" color="#ff8d48" />У костра<ChevronRight size={15} />
        </button>
      </Yarn>}
      {page === 'island' && <Island key={today} today={today} back={back} onContinue={() => open('home')} />}
      {['pause','night'].includes(page) && <Pause night={page === 'night'} {...props} />}
      {page === 'track' && <Tracker {...props} />}
      {page === 'morning' && <Morning key={today} {...props} />}
      {page === 'levels' && <Levels {...props} />}
      {page === 'questions' && <Questions {...props} />}
      {['quest','steps'].includes(page) && <Steps quest={page === 'quest'} pending={profile.intro.pending_step} {...props} />}
      {page === 'method' && <>
        <Say title="Пара минут для себя"><p>Выбери то, что мешает больше всего. Посмотрим, какое действие доступно сегодня.</p></Say>
        <div className="ui-card pause-card"><h3>С чего начать</h3>
          <p>Стресс и выгорание · заметь, что отнимает силы. Отложи одно дело и посмотри, что изменилось.</p>
          <p>Бессонница · оставь одну мысль до утра. Утром расскажи, как спалось.</p>
          <p>Негативные мысли · отдели факты от догадки и подбери другую формулировку.</p>
        </div>
        <button className="ui-button ui-button--primary" onClick={() => open('yarn')}>Выговориться</button>
        <button className="ui-button ui-button--secondary" onClick={() => open('night')}>Подготовиться ко сну</button>
        <Method />
      </>}
      {page === 'picker' && <Choice choose={pick} />}
    </div>
    {topic !== undefined && <TestPicker initialTopic={topic} onClose={close}
      onBack={() => pick(undefined)} />}
  </Page>;
}
