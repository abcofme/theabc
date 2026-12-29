import { useLayoutEffect, useRef } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Lock, PenLine } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ResultContent from '../../components/ResultContent';
import { useProfile } from '../../context/profile';
import { reportLock } from '../reports/reportHelpers';
import { REPORT_TYPES } from '../reports/reportTypes';
import { standPriority } from './weekCards';
import anya from '../../assets/intro/anya-morning.webp';
import events from '../../assets/bonuses/report_repeating_events.webp';
import reactions from '../../assets/bonuses/report_effective_reactions.webp';
import energy from '../../assets/bonuses/report_energy.webp';
import competence from '../../assets/bonuses/report_competence.webp';
import values from '../../assets/reports/my-values.webp';

// Одна неделя Ани из вступительной истории, пять вопросов к тем же записям.
const guides = {
  repeating_events: {
    icon: events,
    question: 'Что сегодня случилось уже не в первый раз? Вспомни ещё один похожий момент.',
    example: `## Снова «на пять минут»

В четверг и понедельник коллега просил быстро посмотреть слайды. Оба раза всё началось с одной правки, а закончилось переделкой презентации.

## Что общего

Каждый раз ты открывала файл, пока вы ещё обсуждали, сколько работы осталось. К концу разговора ты уже вносила правки.`,
  },
  effective_reactions: {
    icon: reactions,
    question: 'Какой была твоя первая реакция? Что произошло потом?',
    example: `## Две похожие просьбы

В четверг ты ответила «давай, посмотрю» и до ночи правила слайды. Во вторник ты уточнила, где нужна помощь, и предложила посмотреть один график.

## Что сработало

Коллеге хватило твоего совета. В семь ты уже сидела у пруда и ждала Лену. Похоже, вопрос о конкретной задаче помог тебе вовремя закончить.`,
  },
  energy: {
    icon: energy,
    question: 'Сколько сил у тебя было до этого дела и сколько осталось после?',
    example: `## Что даёт силы

В среду и пятницу ты начала утро с эскизов. В оба дня вечером у тебя остались силы на прогулку.

## Что забирает силы

В четверг ты сразу открыла рабочий чат. Коллега попросил помочь со слайдами, и ты снова работала допоздна.

## Что получилось проверить

Ты оставила первые 15 минут себе. После этого ты отметила «Стало легче».`,
  },
  competence: {
    icon: competence,
    question: 'С какой задачей сегодня получилось справиться? Что именно тебе помогло?',
    example: `## Что у тебя получилось

В четверг ты уместила три слайда на одном. Во вторник помогла коллеге выделить главное на сложном графике. «Теперь всё видно сразу», — ответил он.

## На что можно опереться

В обоих случаях ты увидела, какие детали мешают понять идею. В пятницу ты так же упростила свой эскиз, оставив в центре одну фигуру.`,
  },
  values: {
    icon: values,
    question: 'Вспомни недавний выбор. Что для тебя в этот момент было важнее всего, какие были приоритеты?',
    example: `## Что для тебя важно

В двух записях ты отметила время с близкими. Ещё в двух — помощь коллегам. В пятницу на первом месте оказалось творчество.

## Одна просьба, разный выбор

В четверг ты задержалась ради слайдов. Ты написала «Мне важно поддержать коллегу, он впервые выступает».

Во вторник он снова попросил помочь. Ты разобрала один график и ушла к пруду. В дневнике осталось «Мне важно провести вечер с Леной».

## О чём подумать

Как ты поняла, что во вторник хватит совета по одному графику?`,
  },
};

const stand = import.meta.env.BASE_URL === '/test/';

function ReportTypes({ type, onSelect }) {
  return <div className="week-types ui-segmented" role="group" aria-label="Вид отчёта">
    {REPORT_TYPES.map(item => <button key={item.id} type="button" aria-pressed={type.id === item.id}
      onClick={() => onSelect(item)}>{item.shortTitle}</button>)}
  </div>;
}

function ReportOption({ item, expanded, lock, hasEntries, today, onSelect, onGo, open }) {
  const panel = useRef(null);
  const { question, icon } = guides[item.id];
  const write = () => onGo({ tab: 'diary', date: today, card: `report-${item.id}`, question, compose: true });
  const showReport = () => onGo({ tab: 'reports', section: 'reports', type: item.id, period: 'week' });
  useLayoutEffect(() => {
    if (expanded) panel.current.scrollIntoView({ block: 'nearest' });
  }, [expanded]);

  return <div ref={panel} className="week-option">
    <button className="week-option-toggle" type="button" aria-expanded={expanded}
      onClick={() => onSelect(expanded ? null : item)}>
      <img src={icon} width="42" height="42" alt="" />
      <span>
        <b>{item.shortTitle}</b>
        <small>{item.subtitle}</small>
      </span>
      {lock && <Lock size={16} aria-label={lock.label} />}
      {expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
    </button>
    {expanded && <div className="week-option-body">
      {lock && !stand && <p className="ui-secondary">{lock.text} {lock.progress}</p>}
      {hasEntries && !lock && <button className="ui-button ui-button--primary" type="button" onClick={showReport}>
        Перейти к отчёту <ArrowRight size={17} />
      </button>}
      {lock && <button className="ui-button ui-button--primary" type="button"
        onClick={() => onGo(lock.target)}>{lock.action}</button>}
      <button className="ui-button ui-button--secondary" type="button"
        onClick={() => open('sample', { type: item })}>Пример отчёта Ани</button>
      <button className="week-report-prompt" type="button" onClick={write}>
        {question}<b><PenLine size={16} />Ответить в дневнике</b>
      </button>
    </div>}
  </div>;
}

export function WeekReports({ type, onSelect, data, today, onGo, open }) {
  const { profile } = useProfile();
  const lock = reportLock(profile);
  const count = data.week.length;
  const values = stand && REPORT_TYPES.find(item => item.id === 'values');
  const marked = stand && data.week.some(standPriority);
  return <section className="ui-card week-report">
    {stand ? <div className="stand-week-values">
      <button type="button" className="week-option-toggle" onClick={() => onGo(count
        ? { tab: 'reports', section: 'reports', type: 'values', period: 'week' }
        : { tab: 'diary', date: today, card: 'report-values', question: guides.values.question, compose: true })}>
        <img src={guides.values.icon} width="42" height="42" alt="" />
        <span><b>{values.shortTitle}</b><small>{marked ? 'Собрать отчёт за неделю' : count ? 'Отметить приоритет' : 'Сделать первую запись'}</small></span>
        <ArrowRight size={20} />
      </button>
      <button type="button" className="ui-button ui-button--secondary mb-3"
        onClick={() => open('sample', { type: values })}>Пример отчёта Ани</button>
      {lock && <p className="ui-secondary mb-3">Для остальных четырёх — по тесту в каждой категории. {lock.progress}</p>}
    </div> : <p className="ui-secondary">
      {!count ? 'Добавь первую запись или посмотри примеры Ани.'
        : data.remaining ? 'Можно начать с одной записи. Пять помогут заметить повторы.'
          : `Для сравнения доступны все записи за неделю (${count}).`}
      {lock && <span className="week-requirement"><Lock size={15} /> Для тем с замком нужны тесты</span>}
    </p>}
    {REPORT_TYPES.map(item => stand && item.id === 'values' ? null : <ReportOption key={item.id} item={item} expanded={type?.id === item.id}
      lock={item.id === 'values' ? null : lock} hasEntries={count > 0}
      today={today} onSelect={onSelect} onGo={onGo} open={open} />)}
  </section>;
}

export function WeekExamples({ type, onSelect, open }) {
  return <>
    <div className="week-example">
      <img src={anya} width="100" height="89" alt="" />
      <div><ClayText as="h3" text="Неделя Ани" /><p>24–30 июня · 5 записей</p><p className="ui-secondary">Пример на вымышленных данных</p></div>
    </div>
    <ReportTypes type={type} onSelect={onSelect} />
    <div className="week-sample" aria-live="polite">
      <ResultContent content={guides[type.id].example} variant="document" contents={false} clayHeadings />
    </div>
    <button className="ui-button ui-button--primary" type="button" onClick={() => open('week')}>Моя неделя <ArrowRight size={18} /></button>
  </>;
}
