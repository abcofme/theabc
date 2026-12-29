import { useState } from 'react';
import { currentUser } from '../../../utils/platform';
import { bookGroup, groupId, readLeads, writeLeads } from './standCrm.js';
import StandCrm from './StandCrm.jsx';
import { CalendarDays, ChevronRight, Heart, MessageCircle, Send, Users } from '../../../components/ClayIcon';
import ClayText from '../../../components/ClayText';
import Page from '../../../components/Page';
import mascot from '../../../assets/intro/diary-wink.webp';
import './friends-lab.css';

function HelpLine() {
  return <section className="friends-stack ui-card">
    <strong>Бесплатная психологическая поддержка</strong>
    <p className="ui-secondary">Российский Красный Крест · для звонков по России</p>
    <a className="ui-button ui-button--secondary" href="tel:88002501859"><Heart size={20} />8 800 250-18-59</a>
    <a href="https://psyhelp.redcross.ru/" target="_blank" rel="noopener noreferrer" className="friends-link">
      Сайт службы и часы работы
    </a>
  </section>;
}

const channel = [
  ['Когда близкий устал', '«Хочешь, я просто послушаю или вместе придумаем, что делать?» Такой вопрос оставляет выбор собеседнику. Попробуйте поменяться ролями и сравнить ощущения.'],
  ['Пять минут после работы', 'Попробуйте договориться о маленькой паузе перед семейными делами. Кто-то любит побыть в тишине, а кому-то хочется сразу обсудить день. Что подходит вам обоим?'],
];

function Room({ back, go, topic, updateTopic, chat, post, invited, invite }) {
  const [message, setMessage] = useState('');
  const send = e => {
    e.preventDefault();
    if (!message.trim()) return;
    post([...chat, message.trim()]);
    setMessage('');
  };
  return <Page title="Чат Азбуки" onBack={back}>
    <div className="friends-stack">
      <details className="friends-pin" open>
        <summary>Закреплено · Правила чата</summary>
        Делимся опытом, знакомимся с психологами и ищем своих людей. Советы участников стоит проверять.
        Не публикуй личные данные и чужую переписку.
      </details>
      <p className="ui-secondary">Демо · Сообщения видишь только ты. Без отправки.</p>
      <div className="ui-card friends-stack">
        <p className="friends-bubble"><b>Аня</b>{topic ? 'После работы мне хочется тишины, а дома все хотят поговорить.' : 'Как сказать, что сейчас нужна поддержка без советов?'}</p>
        <p className="friends-bubble"><b>Вера</b>{topic ? 'Мы даём друг другу полчаса с дороги, потом пьём чай.' : 'Мне помогает фраза «Можно я выговорюсь, а ты побудешь рядом?»'}</p>
        {invited && <p className="friends-bubble"><b>Лида · психолог</b>На встрече потренируемся просить о поддержке. Можно просто слушать или поучаствовать.</p>}
        <div className="friends-log" role="log">
          {chat.map((text, i) => <p className="friends-bubble friends-own" key={i}><b>Ты</b>{text}</p>)}
        </div>
        <form className="friends-stack" onSubmit={send}>
          <textarea aria-label="Сообщение в демочат" rows={2} className="ui-input" value={message}
            placeholder="Напиши пробное сообщение…" maxLength={500} onChange={e => setMessage(e.target.value)} />
          <button type="submit" className="ui-button ui-button--primary" disabled={!message.trim()}><Send size={17} /> Добавить в демочат</button>
        </form>
      </div>
      {!invited && <button className="ui-button ui-button--secondary" onClick={invite}>Пригласить психолога Лиду</button>}
      <button className="ui-button ui-button--secondary" onClick={() => go('group')}>Бесплатная встреча группы</button>
      <button className="ui-button ui-button--quiet" onClick={() => updateTopic(1 - topic)}>Сменить тему разговора</button>
    </div>
  </Page>;
}

const needs = [
  ['Чтобы выслушали', 'У меня трудный день. У тебя есть десять минут просто послушать?'],
  ['Чтобы помогли с делом', 'Я не успеваю всё сделать. Сможешь сегодня взять на себя ужин?'],
  ['Чтобы дали время', 'Мне нужна пауза. Давай я побуду в тишине и вернусь к разговору после чая?'],
];

function Group({ back, booked, onBook, go, stored }) {
  const [need, setNeed] = useState(null);
  const [confirm, ask] = useState(false);
  return <Page title="Групповой коучинг" onBack={back}>
    <div className="friends-stack">
      <section className="ui-card friends-stack">
        <div className="friends-heading">
          <img src={mascot} alt="" width="68" height="76" />
          <ClayText as="h3" text="Как попросить о поддержке" />
        </div>
        <p>Четверг · 19.00 мск · 40 минут · бесплатно</p>
        <p className="ui-secondary">Демо · Без бронирования и отправки. Заявка попадёт в учебный кабинет.</p>
        {booked ? <>
          <p role="status">Демозапись готова.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => go('crm')}>Открыть кабинет психолога</button>
          {confirm ? <>
            <p>Удалить и заявку в кабинете, и заметку?</p>
            <button type="button" className="ui-button ui-button--outline" onClick={() => { onBook(false); ask(false); }}>Да, отменить</button>
            <button type="button" className="ui-button ui-button--quiet" onClick={() => ask(false)}>Оставить</button>
          </> : <button type="button" className="ui-button ui-button--quiet" onClick={() => ask(true)}>Отменить демозапись</button>}
        </> : <button type="button" className="ui-button ui-button--primary" onClick={() => onBook(true)}>Записаться в демогруппу</button>}
        {!stored && <p role="alert">Изменения видны до выхода из «Друзей».</p>}
      </section>
      <section className="ui-card friends-stack">
        <strong>Попробуем в группе</strong>
        <p className="friends-bubble"><b>Лида · психолог</b>Вспомни недавнюю ситуацию, когда было тяжело. Чего хотелось от близкого?</p>
        <p className="friends-bubble"><b>Вера</b>Чтобы меня выслушали. Я обычно жду, пока человек сам догадается.</p>
        {needs.map(([label], i) => <button key={label} aria-pressed={need === i} className={'ui-button ui-button--' + (need === i ? 'primary' : 'secondary')}
          onClick={() => setNeed(i)}>{label}</button>)}
        {need !== null && <p role="status" className="friends-bubble"><b>Лида · психолог</b>Попробуй вслух и замени слова на свои. «{needs[need][1]}»</p>}
      </section>
    </div>
  </Page>;
}

export default function Community() {
  const owner = currentUser()?.id;
  return <CommunityMenu key={owner} owner={owner} />;
}

function CommunityMenu({ owner }) {
  const [pages, setPages] = useState([]);
  const [topic, setTopic] = useState(0);
  const [invited, setInvited] = useState(false);
  const [chats, setChats] = useState({});
  const [{ rows:leads, stored }, setCrm] = useState(() => readLeads(owner));
  const update = rows => setCrm({ rows, stored:writeLeads(owner, rows) });
  const go = page => setPages([...pages, page]);
  const back = () => setPages(pages.slice(0, -1));
  const screen = pages.at(-1);
  const booked = leads.some(item => item.id === groupId);
  const onBook = value => update(bookGroup(leads, value));
  const tiles = [
    { id: 'channel', label: 'Канал Азбуки', icon: <Send /> },
    { id: 'chat', label: 'Общий чат', icon: <MessageCircle /> },
    { id: 'group', label: booked ? 'Моя группа' : 'Бесплатная группа', icon: <CalendarDays /> },
    { id: 'crm', label: 'Кабинет психолога', icon: <Users /> },
  ];
  return <div className="friends-stack">
    <section className="ui-card friends-stack">
      <ClayText as="h3" text="Сообщество" />
      <p className="ui-secondary">Демо меню бота · Без отправки сообщений и заявок.</p>
      <div className="friends-bot">
        {tiles.map(({ id, label, icon }) => <button key={id} className="clay-raised-sm" onClick={() => go(id)}>{icon}{label}</button>)}
      </div>
    </section>
    <HelpLine />
    {screen === 'channel' && <Page title="Канал Азбуки" onBack={back}>
      <div className="friends-stack">
        <p className="ui-secondary">Демонстрационные публикации</p>
        {channel.map(([title, body], i) => <article key={title} className="ui-card friends-stack">
          <ClayText as="h3" text={title} />
          <p>{body}</p>
          <button className="ui-button ui-button--secondary" onClick={() => { setTopic(i); go('chat'); }}>Обсудить в чате <ChevronRight size={16} /></button>
        </article>)}
        <button className="ui-button ui-button--primary" onClick={() => go('group')}>Бесплатная встреча группы</button>
      </div>
    </Page>}
    {screen === 'chat' && <Room back={back} go={go} topic={topic} updateTopic={setTopic} invited={invited}
      invite={() => setInvited(true)} chat={chats[topic] || []} post={messages => setChats({ ...chats, [topic]: messages })} />}
    {screen === 'group' && <Group back={back} booked={booked} onBook={onBook} go={go} stored={stored} />}
    {screen === 'crm' && <StandCrm back={back} leads={leads} update={update} stored={stored} />}
  </div>;
}
