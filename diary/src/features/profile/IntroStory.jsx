import { ArrowRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import avatar from '../../assets/intro/anya-avatar.webp';
import workday from '../../assets/intro/anya-evening.webp';
import diary from '../../assets/intro/anya-diary.webp';
import morning from '../../assets/intro/anya-morning.webp';
import friends from '../../assets/intro/anya-friends.webp';
import './intro-story.css';

const scenes = [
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
  return <section className="intro-story ui-card" aria-label="История Ани">
    <header className="intro-story-header">
      <img className="intro-story-portrait" src={avatar} alt="" width="52" height="52" />
      <div>
        <ClayText as="h2" text="Как это работает?" />
        <p className="ui-secondary">На примере Ани</p>
      </div>
    </header>
    {scenes.map(({ title, image, text, quote }) => (
      <div key={title} className="intro-story-scene">
        <img src={image} alt="" width="640" height="480" loading="lazy" />
        <ClayText as="h3" text={title} />
        <p>{text}</p>
        {quote && <blockquote>{quote}</blockquote>}
      </div>
    ))}
    <button type="button" className="ui-button ui-button--primary" onClick={onStart}>
      Хочу разобраться в себе <ArrowRight size={18} />
    </button>
  </section>;
}
