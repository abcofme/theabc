import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, PenLine } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { diaryTopic } from '../tests/diaryTopics';
import avatar from '../../assets/intro/anya-avatar.webp';
import workday from '../../assets/intro/anya-evening.webp';
import notebook from '../../assets/intro/diary-curious.webp';
import diary from '../../assets/intro/anya-diary.webp';
import morning from '../../assets/intro/anya-morning.webp';
import friends from '../../assets/intro/anya-friends.webp';
import '../diary/entry-game.css';
import './intro-story.css';

// У примера нет доступа к записям, оплате и прогрессу пользователя.
const testId = 21; // «Помощь другим и свои планы», вопрос 401

function TestResult() {
  return <>
    <p>Вы готовы пожертвовать своим свободным временем, чтобы помочь коллеге, который не справляется с работой?</p>
    <div className="story-answer">Ответ Ани <span><Check size={15} /> Да</span></div>
    <div><strong>Результат по 20 ответам</strong>
      <p>Ты часто соглашаешься помочь, даже если придётся отложить свои дела.</p>
    </div>
  </>;
}

function Note() {
  return <>
    <strong>{diaryTopic(testId).question}</strong>
    <blockquote className="story-note">
      <PenLine size={17} />
      Нет, но я весь день помогала коллегам с презентацией. Уже восемь вечера, а я опять ничего не сделала.
    </blockquote>
  </>;
}

function Switcher({ label, options, value, onChange }) {
  return <div className="ui-segmented story-switch" role="group" aria-label={label}>
    {options.map((option, i) => <button key={option} type="button" aria-pressed={i === value}
      onClick={() => onChange(i)}>{option}</button>)}
  </div>;
}

function Reply() {
  const [part, setPart] = useState(0);
  return <>
    <div>
      <div className="comparison-value"><span>Насколько реакция для тебя типична</span><strong>82%</strong></div>
      <div className="comparison-bar" aria-hidden="true"><div style={{ width: '82%' }} /></div>
    </div>
    <Switcher label="Часть ответа" options={['Зеркало', 'Мои предположения']} value={part} onChange={setPart} />
    <p>{part === 0
      ? 'Ты пишешь «ничего не сделала». А ведь весь день помогала коллегам. В твоём списке сделанного этой работы как будто нет.'
      : 'Возможно, тебе проще отложить своё дело, чем попросить коллег подождать. Или ты думала, что поможешь за пару минут.'}</p>
  </>;
}

function Step() {
  const [day, setDay] = useState(0);
  return <>
    <Switcher label="Шаг Ани" options={['Мой шаг', 'Как прошло']} value={day} onChange={setDay} />
    {day === 0 ? <>
      <p>Завтра утром уделю 15 минут своему проекту, прежде чем открыть рабочий чат.</p>
      <div><strong>Что проверить после</strong><p>Хватит ли вечером сил на прогулку?</p></div>
    </> : <>
      <strong className="story-outcome"><Check size={18} /> Стало легче</strong>
      <p>Успела набросать план проекта до первого сообщения. Вечером даже позвала подругу гулять.</p>
    </>}
  </>;
}

function Report() {
  const [period, setPeriod] = useState(1);
  const week = period === 0;
  return <>
    <Switcher label="Период отчёта" options={['Неделя', 'Месяц']} value={period} onChange={setPeriod} />
    <div className="story-period">{week ? '24–30 июня · 5 записей' : '1–30 июня · 18 записей'}</div>
    <div><strong>Что даёт силы</strong><p>{week
      ? 'В среду и пятницу ты начала со своего проекта. В оба вечера вышла гулять.'
      : 'В 6 из 8 дней, когда ты начинала со своего дела, хватало сил на прогулку.'}</p></div>
    <div><strong>Что забирает силы</strong><p>{week
      ? 'В четверг ты до ночи правила чужие слайды и отменила встречу.'
      : 'Если утро начиналось с чата, свои дела чаще тянулись до ночи.'}</p></div>
  </>;
}

const scenes = [
  { title: 'Тест о помощи другим', image: workday, Demo: TestResult, next: 'К записи Ани' },
  { title: 'Запись Ани', image: notebook, Demo: Note, next: 'Спросить у дневника' },
  { title: 'Ответ дневника', image: diary, Demo: Reply, next: 'Что попробовать?' },
  { title: 'Маленький шаг', image: morning, Demo: Step, next: 'К отчёту Ани' },
  { title: 'Отчёт «Энергия»', image: friends, Demo: Report, next: 'Хочу разобраться в себе' },
];

export default function IntroStory({ onStart }) {
  const [index, setIndex] = useState(0);
  const root = useRef(null);
  const touch = useRef(null);
  const last = index === scenes.length - 1;

  function show(next) {
    if (next < 0 || next >= scenes.length || next === index) return;
    if (root.current.querySelector('.story-switch:focus-within')) root.current.focus({ preventScroll: true });
    setIndex(next);

    // Если видна лишь часть истории, доводим её до края окна над нижним меню.
    const pane = root.current.closest('.app-main');
    if (!pane) return;
    const rect = root.current.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    const nav = pane.parentElement.querySelector('.clay-navigation');
    const bottom = nav?.getBoundingClientRect().top ?? bounds.bottom;
    pane.scrollTop += Math.min(rect.top - bounds.top - 8, Math.max(0, rect.bottom - bottom + 8));
  }

  function swipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(end.clientY - start.clientY) * 1.5) {
      show(index + (dx < 0 ? 1 : -1));
    }
  }

  function tap(event) {
    if (event.target.closest('button') || !window.getSelection()?.isCollapsed) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    show(index + (event.clientX - left < width / 2 ? -1 : 1));
  }

  return <section className="intro-story ui-card" ref={root} tabIndex={-1}
    aria-label="История Ани" aria-roledescription="карусель"
    onKeyDown={event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'ArrowLeft') show(index - 1);
      if (event.key === 'ArrowRight') show(index + 1);
    }}>
    <header className="intro-story-header">
      <img className="intro-story-portrait" src={avatar} alt="" width="44" height="44" />
      <div><ClayText as="h2" text="Как это работает?" /><p className="ui-secondary">На примере Ани</p></div>
      <span>{index + 1} из {scenes.length}</span>
    </header>
    <div className="story-progress" role="group" aria-label="Эпизоды истории">
      {scenes.map(({ title }, i) => <button key={title} type="button" data-read={i < index}
        aria-label={title} aria-current={i === index ? 'step' : undefined} onClick={() => show(i)} />)}
    </div>
    <div className="story-pages" aria-live="polite" aria-atomic="true" onClick={tap}
      onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
      onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
      {scenes.map(({ title, image, Demo }, i) => (
        <article className="story-page" key={title} inert={i !== index} aria-hidden={i !== index}>
          <div className="story-scene">
            <img src={image} alt="" width="180" height="135" draggable="false" />
            <ClayText as="h3" text={title} />
          </div>
          <div className="story-demo"><Demo /></div>
        </article>
      ))}
    </div>
    <div className="story-actions">
      {index > 0 && <button type="button" className="ui-button ui-button--outline" aria-label="Предыдущая карточка"
        onClick={() => show(index - 1)}><ArrowLeft size={18} /></button>}
      <button type="button" className="ui-button ui-button--primary"
        onClick={() => last ? onStart() : show(index + 1)}>
        {scenes[index].next} <ArrowRight size={17} />
      </button>
    </div>
  </section>;
}
