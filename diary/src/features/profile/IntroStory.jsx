import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { Pause, Career, TestResult, Note, Reply, Step, Report, Sleep, Values } from './StoryExamples';
import avatar from '../../assets/intro/anya-avatar.webp';
import workday from '../../assets/intro/anya-evening.webp';
import notebook from '../../assets/intro/diary-curious.webp';
import diary from '../../assets/intro/anya-diary.webp';
import morning from '../../assets/intro/anya-morning.webp';
import friends from '../../assets/intro/anya-friends.webp';
import night from '../../assets/intro/diary-night.webp';
import values from '../../assets/reports/my-values.webp';
import career from '../../assets/intro/topic-work.webp';
import './intro-story.css';

const scenes = [
  ...(import.meta.env.BASE_URL === '/test/' ? [{
    title: 'В голове шумно', when: '31 мая · 21:40', image: diary,
    body: 'Аня закрыла рабочий чат, но мысленно всё ещё отвечала на сообщения. «Может, я вообще не ту профессию выбрала?» Она открыла дневник.',
    example: 'Разгрузка · напряжение', Demo: Pause, next: 'Как выбрать тест?',
  },
  {
    title: 'А что мне интересно?', when: '1 июня · 8:00', image: career,
    body: 'Из четырёх тем Аня выбрала «О работе». По пяти ответам дневник предложил тест Холланда. Аня прошла его и достала альбом для эскизов.',
    example: 'Профориентация', Demo: Career, next: 'В конце рабочего дня',
  }] : []),
  {
    title: 'Всего на пять минут', when: '1 июня · 17:30', image: workday,
    body: 'Аня спешила к Лене. «Поможешь со слайдами?» — спросил коллега. Утром Аня прошла тест в «Азбуке Я». Там был почти такой же вопрос.',
    example: 'Тест о помощи другим', Demo: TestResult, next: 'Что было дальше?',
  },
  {
    title: 'Два часа спустя', when: '1 июня · 19:30', image: notebook,
    body: 'Лена прислала фото их скамейки у пруда. Аня всё ещё правила слайды. «Давай в другой раз», — ответила она и открыла дневник.',
    example: 'Запись Ани', Demo: Note, next: 'Прочитать ответ',
  },
  {
    title: 'Одно слово', when: '1 июня · 19:32', image: diary,
    body: '«Я бы никогда не сказала Лене, что она весь вечер ничего не делала», — подумала Аня, перечитав ответ.',
    Demo: Reply, next: 'На следующее утро',
  },
  {
    title: 'Утро без чатов', when: '2 июня · 8:15', image: morning,
    body: 'Аня поставила таймер на 15 минут и села рисовать. Когда он прозвенел, первый эскиз был готов.',
    example: 'Маленький шаг', Demo: Step, next: 'Через месяц',
  },
  {
    title: 'В семь у пруда', when: '30 июня · 18:55', image: friends,
    body: 'В конце месяца Аня читала отчёт на той самой скамейке у пруда. На этот раз она пришла раньше Лены.',
    Demo: Report, next: 'Спустя три месяца',
  },
  ...(import.meta.env.BASE_URL === '/test/' ? [{
    title: 'До утра подождёт', when: '31 августа · 22:15', image: night,
    body: 'За три месяца Аня заметила, сколько радости в мелочах. В тёплой кружке на балконе. В десяти минутах тишины утром. В прогулке с альбомом.',
    example: 'Дневник и сон', Demo: Sleep, next: 'Что Аня сказала Лене?',
  }] : []),
  {
    title: 'Давай вдвоём?', when: '1 сентября · 18:30', image: values,
    body: 'Лена позвала Аню на вечеринку. Впервые Аня прямо сказала, как ей хочется общаться. Теперь они у пруда. Лена рассказывает про отпуск, Аня рисует уток.',
    example: 'Мои ценности', Demo: Values, next: 'Хочу разобраться в себе',
  },
];

export default function IntroStory({ id, onStart }) {
  const [index, setIndex] = useState(0);
  const root = useRef(null);
  const touch = useRef(null);
  const last = index === scenes.length - 1;

  function show(next) {
    if (next < 0 || next >= scenes.length || next === index) return;
    if (root.current.querySelector('.story-demo:focus-within')) root.current.focus({ preventScroll: true });
    setIndex(next);

    // Если видна лишь часть истории, доводим её до края окна над нижним меню.
    const pane = root.current.closest('.app-main, .app-overlay .overflow-y-auto');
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
    if (event.target.closest('button, .reply-sheet') || !window.getSelection()?.isCollapsed) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    show(index + (event.clientX - left < width / 2 ? -1 : 1));
  }

  return <section id={id} className="intro-story ui-card" ref={root} tabIndex={-1}
    aria-label="История Ани" aria-roledescription="карусель"
    onKeyDown={event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'ArrowLeft') show(index - 1);
      if (event.key === 'ArrowRight') show(index + 1);
    }}>
    <header className="intro-story-header">
      <img className="intro-story-portrait" src={avatar} alt="" width="44" height="44" />
      <div><ClayText as="h2" text="История Ани" /><p className="ui-secondary">Как работает «Азбука Я»</p></div>
      <span>{index + 1} из {scenes.length}</span>
    </header>
    <div className="story-progress" role="group" aria-label="Эпизоды истории">
      {scenes.map(({ title }, i) => <button key={title} type="button" data-read={i < index}
        aria-label={title} aria-current={i === index ? 'step' : undefined} onClick={() => show(i)} />)}
    </div>
    <div className="story-pages" aria-live="polite" aria-atomic="true" onClick={tap}
      onTouchStart={event => { touch.current = event.touches.length === 1 && !event.target.closest('.reply-sheet') ? event.touches[0] : null; }}
      onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
      {scenes.map(({ title, when, image, body, example, Demo }, i) => (
        <article className="story-page" key={title} inert={i !== index} aria-hidden={i !== index}>
          <div className="story-scene">
            <img src={image} alt="" width="180" height="135" draggable="false" />
            <div>
              <p className="ui-secondary">{when}</p>
              <ClayText as="h3" text={title} />
            </div>
          </div>
          <p className="story-narrative">{body}</p>
          <div className="story-demo">
            {example && <h4>{example}</h4>}
            <Demo />
          </div>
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
