import { ArrowRight, PenLine } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ResultContent from '../../components/ResultContent';
import { useProfile } from '../../context/profile';
import { reportLock } from '../reports/reportHelpers';
import { periodLabel, REPORT_TYPES } from '../reports/reportTypes';
import { entriesLabel } from './reportWeek';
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

function ReportTypes({ type, onSelect }) {
  return <div className="week-types ui-segmented" role="group" aria-label="Вид отчёта">
    {REPORT_TYPES.map(item => <button key={item.id} type="button" aria-pressed={type.id === item.id}
      onClick={() => onSelect(item)}>{item.shortTitle}</button>)}
  </div>;
}

export function WeekReports({ type, onSelect, data, today, onGo, open }) {
  const { profile } = useProfile();
  const lock = type.id === 'values' ? null : reportLock(profile);
  const { icon, question } = guides[type.id];
  const write = () => onGo({ tab: 'diary', date: today, card: `report-${type.id}`, question, compose: true });
  const showReport = () => onGo({ tab: 'profile', section: 'reports', type: type.id, period: 'week' });

  return <section className="ui-card week-report">
    <ClayText as="h3" text="Выбери отчёт" />
    <p>{periodLabel({ period_start: data.start, period_end: today })} · {entriesLabel(data.week.length)}</p>
    <p className="ui-secondary">Для всех пяти отчётов я соберу записи за неделю. Пять записей — ориентир для сравнения.</p>
    <ReportTypes type={type} onSelect={onSelect} />
    {!lock && data.week.length > 0 && <button className="ui-button ui-button--primary" type="button" onClick={showReport}>
      Открыть отчёт <ArrowRight size={17} />
    </button>}
    <button className="ui-button ui-button--outline" type="button" onClick={() => open('sample')}>Пример отчёта Ани</button>
    <button className="week-report-prompt" type="button" onClick={write}>
      <img src={icon} width="42" height="42" alt="" />
      <span aria-live="polite">{question}<b><PenLine size={15} /> Ответить в дневнике</b></span>
    </button>
    {lock && <>
      <p className="ui-secondary">{lock.text} {lock.progress}</p>
      <button className="ui-button ui-button--primary" type="button" onClick={() => onGo(lock.target)}>{lock.action}</button>
    </>}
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
