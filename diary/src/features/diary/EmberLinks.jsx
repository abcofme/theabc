import { useState } from 'react';
import { ChevronRight, PenLine, Sparkles } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { formatDay } from '../reports/reportTypes';
import still from '../../assets/ember/still.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import './ember-links.css';

export function EmberButton({ links, open }) {
  const first = links.cards[0];
  const labels = {
    off: 'Найти связи с ИИ', loading: 'Огонёк ищет связи…', insufficient: 'Как найти связь?',
    ready: 'Наблюдения огонька', error: 'Повторить поиск связей', limit: 'Поиск на паузе',
  };
  return <button type="button" className="ember-open" onClick={() => open('links')}>
    <Sparkles size={24} />
    <span aria-live="polite">
      {first && <small>Огонёк заметил связь</small>}
      {first?.title ?? labels[links.status]}
    </span>
    <ChevronRight size={16} />
  </button>;
}

export function CardSources({ card, week }) {
  if (!card.entryIds) return null;
  return <details className="week-source">
    <summary>{card.ai ? 'На чём основана связь' : card.entryIds.length > 1 ? 'Вспомнить обе записи' : 'Вспомнить запись'}</summary>
    {card.entryIds.map(id => {
      const e = week.find(entry => entry.id === id);
      if (!e) return null;
      return <p key={id}><b>{formatDay(e.date)}</b>
        {[e.event, e.reaction, e.addition, e.journey?.note].filter(Boolean).join(' ')}
        {e.journey?.outcome && <span className="block">{e.journey.step} · {e.journey.outcome}</span>}
      </p>;
    })}
    {card.test && <p><b>Тест «{card.test.name}»</b>{card.test.result_text}</p>}
  </details>;
}

const messages = {
  off: ['Что связывает разные дни?', 'Иногда в споре с коллегой и в разговоре с другом повторяется один и тот же выбор. Я поищу такие моменты и покажу, где их заметил.'],
  loading: ['Сравниваю ситуации…', 'Можно вернуться к дневнику. Если найду связь, покажу её рядом с огоньком.'],
  insufficient: ['Нужно немного больше', 'Для сравнения нужны две записи за последние семь дней или одна запись и содержательный результат теста.'],
  ready: ['Пока не вижу связи', 'Мне пока не на что уверенно опереться. Вспомни ещё один момент, когда всё получилось иначе, чем обычно.'],
  error: ['Анализ не завершился', 'Попробуй ещё раз немного позже. Дневник и обычные карты доступны.'],
  limit: ['На сегодня всё', 'Продолжу искать новые связи завтра. Сейчас можно открыть карту дня.'],
};

export default function EmberLinks({ links, week, today, onGo, open }) {
  const { cards, enabled, status, toggle } = links;
  const [selected, setSelected] = useState(null);
  const index = Math.max(0, cards.findIndex(c => c.id === selected));
  const card = cards[index];
  const [title, description] = messages[status];
  const write = () => onGo({ tab: 'diary', date: today, card: card?.id, question: card?.question, compose: true });
  return <div className="week-deck ember-deck">
    <section className="ui-card week-question" key={card?.id ?? status} aria-live="polite">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
        <img src={card ? joy : idle} width="100" height="100" alt="" />
      </picture>
      {card && <p className="ui-secondary">Предположение ИИ · {card.dates.map(formatDay).join(' · ')}</p>}
      <ClayText as="h3" text={card?.title ?? title} />
      <p>{card?.context ?? description}</p>
      {card && <>
        <CardSources card={card} week={week} />
        <strong>{card.question}</strong>
      </>}
    </section>
    {!enabled ? <>
      <p className="ui-secondary">Если включить поиск, огонёк будет передавать в Timeweb Cloud AI записи за 7 дней, в том числе сохранённые без ответа, и результаты тестов. Используй вымышленные данные. Отключить поиск можно здесь.</p>
      <button className="ui-button ui-button--primary" onClick={() => toggle(true)}>Включить ИИ огонька</button>
    </> : <>
      {card && <button className="ui-button ui-button--primary" onClick={write}><PenLine size={17} /> Ответить в дневнике</button>}
      {cards.length > 1 && <button className="ui-button ui-button--secondary"
        onClick={() => setSelected(cards[(index + 1) % cards.length].id)}>Другая связь · {index + 1} из {cards.length}</button>}
      {status === 'error' && <button className="ui-button ui-button--primary" onClick={links.retry}>Попробовать снова</button>}
      {!card && status !== 'loading' && <button className="ui-button ui-button--secondary" onClick={() => open('cards')}>Открыть карту дня</button>}
      <p className="ui-secondary">Когда записи или результаты тестов изменятся, я снова поищу связи. Мои предположения можно оспорить.</p>
      <button className="ui-button ui-button--quiet" onClick={() => toggle(false)}>Отключить ИИ огонька</button>
    </>}
  </div>;
}
