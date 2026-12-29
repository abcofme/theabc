import { useState } from 'react';
import { ChevronRight, PenLine, Sparkles } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { isGuest } from '../../utils/platform';
import { formatDay } from '../reports/reportTypes';
import still from '../../assets/ember/still.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import './ember-links.css';

export function EmberButton({ links, open }) {
  const first = links.cards[0];
  const labels = {
    loading: 'Огонёк ищет связи…', insufficient: 'Как огонёк ищет связи?',
    ready: 'Наблюдения огонька', error: 'Поиск временно недоступен', limit: 'Поиск на паузе',
  };
  if (!first) return <button type="button" className="ember-status" onClick={() => open('links')}>
    <Sparkles size={20} /><span aria-live="polite">{labels[links.status]}</span><ChevronRight size={15} />
  </button>;
  return <button type="button" className="ember-open" onClick={() => open('links')}>
    <span className="ember-caption">
      <Sparkles size={21} />
      {import.meta.env.BASE_URL === '/test/' && isGuest() ? 'Пример связи' : 'Огонёк заметил связь'}
      <ChevronRight size={16} />
    </span>
    <b>{first.title}</b>
    <span className="ember-preview">{first.context}</span>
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
  loading: ['Сравниваю ситуации…', 'Можно вернуться к дневнику. Если найду связь, покажу её рядом с огоньком.'],
  insufficient: ['Нужно немного больше', 'Для сравнения нужны две записи за последние семь дней или одна запись и содержательный результат теста.'],
  ready: ['Пока не вижу связи', 'Мне пока не на что уверенно опереться. Вспомни ещё один момент, когда всё получилось иначе, чем обычно.'],
  error: ['Анализ не завершился', 'Вернусь к поиску при следующей записи или открытии дневника.'],
  limit: ['На сегодня всё', 'Продолжу искать новые связи завтра. Сейчас можно открыть карту дня.'],
};

export default function EmberLinks({ links, week, today, onGo, open }) {
  const { cards, status } = links;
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
      {card && <p className="ui-secondary">{import.meta.env.BASE_URL === '/test/' && isGuest() ? 'Пример связи' : 'Предположение ИИ'} · {card.dates.map(formatDay).join(' · ')}</p>}
      <ClayText as="h3" text={card?.title ?? title} />
      <p>{card?.context ?? description}</p>
      {card && <>
        <CardSources card={card} week={week} />
        <strong>{card.question}</strong>
      </>}
    </section>
    {card && <button className="ui-button ui-button--primary" onClick={write}><PenLine size={17} /> Ответить в дневнике</button>}
    {cards.length > 1 && <button className="ui-button ui-button--secondary"
      onClick={() => setSelected(cards[(index + 1) % cards.length].id)}>Другая связь · {index + 1} из {cards.length}</button>}
    {!card && status !== 'loading' && <button className="ui-button ui-button--secondary" onClick={() => open('cards')}>Открыть карту дня</button>}
    <p className="ui-secondary">{import.meta.env.BASE_URL === '/test/'
      ? isGuest() ? 'В гостевом профиле я показываю готовые примеры. Используй только вымышленные данные.'
        : 'Я ищу связи в фоне через Timeweb Cloud AI. Сравниваю результаты тестов и записи за 7 дней, включая сохранённые без ответа. Используй только вымышленные данные.'
      : 'Огонёк с помощью ИИ сравнивает результаты тестов и записи за 7 дней, на которые дневник уже ответил. Дополнительные листики за поиск связей не списываются.'}</p>
  </div>;
}
