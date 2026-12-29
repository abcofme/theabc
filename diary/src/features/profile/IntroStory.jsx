import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, X } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import workday from '../../assets/tests/questions/generated/test-6-question-526.webp';
import diary from '../../assets/tests/questions/generated/test-19-question-362.webp';
import morning from '../../assets/tests/questions/generated/test-6-question-530.webp';
import friends from '../../assets/tests/questions/generated/test-9-question-164.webp';
import './intro-story.css';

const cards = [
  {
    title: 'От теста к дневнику',
    image: workday,
    text: 'По тесту Аня часто ставит чужие просьбы выше своих планов. Вот её запись вечером того же дня.',
    quote: '«Весь день помогала коллегам. Вечером опять ругала себя, что ничего не сделала».',
  },
  {
    title: 'Ответ дневника',
    image: diary,
    text: '«Похоже, ты называешь „ничего не сделала“ день, когда сделала очень много для других, но ничего для себя».',
  },
  {
    title: 'Маленький шаг',
    image: morning,
    text: '«Попробуй завтра начать утро с одного собственного дела, прежде чем открывать рабочие чаты».',
  },
  {
    title: 'Отчёт через месяц',
    image: friends,
    text: 'Аня заметила, что в дни, когда начинала утро со своих задач, у неё чаще оставались силы на вечерние прогулки и встречи с друзьями.',
  },
];

export default function IntroStory({ onStart }) {
  const [index, setIndex] = useState(null);
  const trigger = useRef(null);
  const story = useRef(null);
  const touch = useRef(null);
  const card = cards[index];
  const last = index === cards.length - 1;

  useLayoutEffect(() => {
    if (!story.current) return;
    story.current.closest('.overflow-y-auto')?.scrollTo({ top: 0 });
    if (!story.current.contains(document.activeElement)) story.current.focus({ preventScroll: true });
  }, [index]);

  const close = () => {
    setIndex(null);
    trigger.current?.focus({ preventScroll: true });
  };
  const back = () => index ? setIndex(index - 1) : close();
  const next = () => {
    if (!last) return setIndex(index + 1);
    setIndex(null);
    onStart();
  };
  const swipe = event => {
    const start = touch.current;
    touch.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(end.clientY - start.clientY) * 1.5) return;
    if (dx < 0 && !last) next();
    if (dx > 0 && index) back();
  };

  return <>
    <button type="button" ref={trigger} className="intro-story-link clay-raised-sm"
      aria-haspopup="dialog" onClick={() => setIndex(0)}>
      <span className="intro-story-portrait" style={{ backgroundImage: `url("${diary}")` }} aria-hidden="true" />
      <span>
        <ClayText text="Как это работает?" />
        <span className="ui-secondary">На примере Ани</span>
      </span>
      <ChevronRight size={18} />
    </button>
    {card && <Page title="История Ани" onBack={back}>
      <section ref={story} className="intro-story" tabIndex={-1}
        onKeyDown={event => {
          if (event.key === 'Escape') close();
          if (event.key === 'ArrowLeft' && index) back();
          if (event.key === 'ArrowRight' && !last) next();
        }}>
        <div className="intro-story-header">
          <div className="intro-story-progress" aria-hidden="true">
            {cards.map(({ title }, i) => <span key={title} data-read={i <= index} />)}
          </div>
          <span className="ui-secondary">{index + 1} из {cards.length}</span>
          <button type="button" className="ui-icon-button" aria-label="Закрыть историю" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <article className="intro-story-card ui-card" aria-live="polite" aria-atomic="true"
          onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
          onTouchCancel={() => { touch.current = null; }} onTouchEnd={swipe}>
          <div key={card.title} className="intro-story-scene">
            <img src={card.image} width="640" height="427" alt="" draggable="false" />
            <ClayText as="h3" text={card.title} />
            <p>{card.text}</p>
            {card.quote && <blockquote>{card.quote}</blockquote>}
          </div>
        </article>
        <div className="intro-story-actions">
          {index > 0 && <button type="button" className="ui-button ui-button--outline"
            aria-label="Предыдущая карточка" onClick={back}><ArrowLeft size={18} /></button>}
          <button type="button" className="ui-button ui-button--primary" onClick={next}>
            {last ? 'Хочу разобраться в себе' : <>Далее <ArrowRight size={18} /></>}
          </button>
        </div>
      </section>
    </Page>}
  </>;
}
