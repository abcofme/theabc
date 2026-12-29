import { useState, useEffect, useRef } from 'react';
import { ArrowRight, Check, ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { lazyScreen } from '../../components/lazyScreen';
import { api } from '../../utils/api';
import { overviewPath } from '../diary/useDiary';
import { weekProgress } from '../diary/reportWeek';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import TestPicker from '../diary/TestPicker';
import DiaryTopicBanner from '../tests/DiaryTopicBanner';
import IntroStory from '../profile/IntroStory';
import { Pause, Tracker, Morning, Say, Choice, Method } from './Pause';
import { ideas, levels } from './observations';
import { recordDay, setJourney } from './journey';
import useJourney from './useJourney';
import flame from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';
import './path.css';

const Lab = lazyScreen(() => import('./Lab'));
const Pond = lazyScreen(() => import('./pond/Pond'));
const Yarn = lazyScreen(() => import('./yarn/Yarn'));
const Island = lazyScreen(() => import('./island/Island'));

const checklist = [
  ['Знакомство с дневником', 'Первый экран и пример результата', 'home'],
  ['Огонёк недели', 'Общая шкала и пять видов отчётов', 'week'],
  ['Задание из ответа', 'Принять шаг, попробовать и зажечь звезду', 'quest'],
  ['Карты дневника', 'Вопросы, совпадения и поиск связей с ИИ', 'cards'],
  ['Мои пять уровней', 'От теста до первого отчёта', 'levels'],
  ['Друзья и сообщество', 'Карточки, бот, чат, встреча, помощь и CRM', 'friends'],
  ['Маленькие шаги', 'Выбрать действие и заметить перемену', 'steps'],
  ['Для кого Азбука', 'Интересы, примеры чтения и предложения', 'audience'],
  ['О чём думаешь?', '4 темы, 5 вопросов и выбор из 20 тестов', 'picker'],
  ['Что спросить у дневника?', 'Четыре вопроса по результату теста', 'questions'],
  ['Выговориться', 'Распутать клубок или разобрать момент дня у костра', 'yarn'],
  ['Три месяца с Аней', 'История с примерами настоящих функций', 'story'],
  ['Сон и состояние', 'Вечер, утро и сравнение по дням', 'night'],
  ['Что беспокоит', 'Стресс, сон, усталость и мысли', 'method'],
  ['Подарить Premium', 'Четыре срока и персональная открытка', 'gifts'],
  ['Мои ценности', 'Приоритеты в разных ситуациях', 'values'],
  ['Разбор продукта', 'Воронка, тесты, ответы, тексты и экраны', 'review'],
  ['Цена и пробный период', 'Конкуренты, расчёт и примерка Premium', 'pricing'],
];
const titles = Object.fromEntries([...checklist.map(([name,, id]) => [id, name]),
  ['island', 'Выговориться'], ['plan', 'Все 18 пунктов'], ['track', 'Сон и состояние'], ['morning', 'Доброе утро'], ['night', 'Перед сном'],
  ['pause', 'Разгрузить голову'], ['pond', 'Пруд с лягушонком'],
  ['levels', 'Глубина знакомства'], ['questions', 'После теста'], ['quest', 'Задание от огонька']]);

function Levels({ open, go, today }) {
  const { profile } = useProfile();
  const [records, setRecords] = useState(null);
  const [error, fail] = useState(false);
  const { log } = useJourney();
  useEffect(() => {
    let stop = false;
    api(overviewPath(today)).then(res => { if (!stop) setRecords(weekProgress(res.entries, today).week); })
      .catch(() => { if (!stop) fail(true); });
    return () => { stop = true; };
  }, [today]);
  const entries = records ?? [];
  const done = levels(profile, entries, Object.values(log ?? {}).some(day => day.outcome));
  const order = [
    ['Узнать себя', 'Пройти тест по своей теме', 'picker'],
    ['Заметить событие', 'Написать или надиктовать запись', 'diary'],
    ['Попробовать иначе', 'Уточнить ситуацию и отметить результат шага', profile.intro.pending_step ? 'pending' : 'steps'],
    ['Собрать неделю', 'Записей за 7 дней · ' + entries.length + ' из ' + FEW_ENTRIES, 'week'],
    ['Увидеть картину', 'Открыть отчёт по записям', 'reports'],
  ];
  const next = done.indexOf(false);
  return <>
    <Say image={next === -1 ? star : flame} title={done.filter(Boolean).length + ' из 5 уровней'}>
      <p>{next === -1 ? 'Поздравляю! Можно сравнить разные периоды.' : 'Можно идти в своём темпе. Я отмечу, что уже получилось.'}</p>
    </Say>
    {!records && <p role="status">{error ? 'Не удалось сверить записи за неделю.' : 'Сверяю записи…'}</p>}
    <div className="path-list">{order.map(([title, label, action], i) => <button key={title}
      data-on={!!done[i]} aria-current={i === next ? 'step' : undefined}
      onClick={() => action === 'pending' ? go({ tab: 'diary', date: today, checkStep: true }) : open(action)}>
      <b>{done[i] ? <Check size={18} /> : i + 1}</b><span>{title}<small>{label}</small></span><ChevronRight size={17} />
    </button>)}</div>
    <p className="ui-secondary">Пять записей — ориентир для сравнения за неделю. Каждый отчёт можно открыть, как только выполнены его условия.</p>
    <button className="ui-button ui-button--secondary" onClick={() => open('track')}>Сон и состояние</button>
  </>;
}

function Steps({ today, open, go, quest }) {
  const { profile } = useProfile();
  const { task, concern } = useJourney();
  const [choosing, change] = useState(!task && !quest);
  const current = task && !choosing ? task : null;
  const [topic, select] = useState(concern ?? 0);
  const choose = action => {
    setJourney({ task: { action, day: today } });
    change(false);
  };
  function complete(outcome) {
    setJourney({ task: { ...current, outcome } });
    recordDay(today, { outcome, action: current.action });
  }
  return <>
    <Say image={current?.outcome ? star : flame} title={current?.outcome ? 'Попытка засчитана!' : quest ? 'Могу предложить попробовать' : 'Один шаг на сегодня'}>
      <p>{quest ? 'Выбери шаг и попробуй его в жизни. За отметку о попытке огонёк даст звезду.' : 'Выбирай то, что можно проверить за один день.'}</p>
    </Say>
    {profile.intro.pending_step && <button className="ui-button ui-button--primary"
      onClick={() => go({ tab: 'diary', date: today, checkStep: true })}>Отметить задание из дневника</button>}
    {quest && !current && !choosing ? <div className="ui-card pause-card">
      <strong>Пример Ани</strong>
      <p>Оставь первые 15 минут на эскиз. Потом открой рабочий чат.</p>
      <button className="ui-button ui-button--primary" onClick={() => choose('Сначала 15 минут на своё дело, потом открою чат')}>Попробовать такой шаг</button>
      <button className="ui-button ui-button--secondary" onClick={() => change(true)}>Выбрать другой шаг</button>
    </div> : current ? <section className="ui-card pause-card">
      <strong className="pause-note">{current.action}</strong>
      {current.outcome ? <p role="status">Твоя отметка · {current.outcome}. Что хочется запомнить?</p> : <>
        <b>Как стало после попытки?</b>
        {['Стало легче', 'Без перемен', 'Стало труднее'].map(s =>
          <button key={s} onClick={() => complete(s)} className="pause-option">{s}<ChevronRight size={16} /></button>)}
      </>}
      {current.outcome && <button className="ui-button ui-button--secondary" onClick={() => open('week')}>Моя звезда у огонька</button>}
      <button className="ui-button ui-button--secondary" onClick={() => change(true)}>Выбрать новый шаг</button>
    </section> : <section className="ui-card pause-card">
      <div className="pause-pills">{['Стресс', 'Сон', 'Усталость', 'Мысли'].map((s, i) =>
        <button key={s} aria-pressed={i === topic} onClick={() => select(i)}>{s}</button>)}</div>
      <strong>{ideas[topic][0]}</strong>
      {ideas[topic].slice(1).map(s => <button key={s} className="pause-option" onClick={() => choose(s)}>{s}<ChevronRight size={16} /></button>)}
    </section>}
    <button className="ui-button ui-button--primary" onClick={() => current ?
      go({ tab: 'diary', date: today, compose: true, card: 'habit-' + current.day,
        question: 'Твой шаг «' + current.action + '». ' + (current.outcome ? current.outcome + '. ' : '') + 'Что произошло?' })
      : open('diary')}>{current ? 'Рассказать об этом дневнику' : 'Перейти в дневник'}</button>
    <p className="ui-muted">Одна звезда за день с маленьким шагом. Эти шаги остаются на устройстве. В отчёт попадёт только то, что ты сохранишь в дневнике.</p>
  </>;
}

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
  const { navigate, openBilling } = useAppNav();
  const [stack, set] = useState([['levels', 'yarn', 'island', 'pond', 'pause', 'night', 'track', 'morning', 'steps',
    'quest', 'questions', 'story', 'review', 'audience', 'pricing', 'method', 'picker'].includes(initial) ? initial : 'plan']);
  const [topic, pick] = useState(undefined);
  const page = stack.at(-1);
  const go = target => { close(); navigate(target); };
  const open = key => {
    if (key === 'home') return go({ tab: 'profile', showIntro: true });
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
        <p className="ui-secondary">Тестовая версия. Для проверки используй вымышленные ситуации. ИИ ищет связи у огонька. Ответы дневника и платёжные операции показаны на примерах.</p>
        <div className="path-list">{checklist.map(([name, label, id], i) =>
          <button key={id} onClick={() => { scroll.current = list.current.closest('.overflow-y-auto').scrollTop; open(id); }}>
            <b>{i + 1}</b><span>{name}<small>{label}</small></span><ChevronRight size={17} />
          </button>)}</div>
        <button className="ui-button ui-button--primary" onClick={() => open('diary')}>Открыть диалог <ArrowRight size={18} /></button>
      </>}
      {page === 'pond' && <Pond today={today} go={go} back={back} />}
      {page === 'yarn' && <Yarn key={today} today={today} back={back} island={() => open('island')} />}
      {page === 'island' && <Island key={today} today={today} back={back} />}
      {['pause','night'].includes(page) && <Pause night={page === 'night'} {...props} />}
      {page === 'track' && <Tracker {...props} />}
      {page === 'morning' && <Morning {...props} />}
      {page === 'levels' && <Levels {...props} />}
      {page === 'questions' && <Questions {...props} />}
      {['quest','steps'].includes(page) && <Steps quest={page === 'quest'} {...props} />}
      {page === 'story' && <div className="intro-home"><IntroStory onStart={() => open('pause')} /></div>}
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
