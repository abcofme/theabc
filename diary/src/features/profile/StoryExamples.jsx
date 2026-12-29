import { useState } from 'react';
import { Check, PenLine } from '../../components/ClayIcon';
import ResultContent from '../../components/ResultContent';
import EntryGame from '../diary/EntryGame';
import { Reflection } from '../diary/Reflection';
import { diaryTopic } from '../tests/diaryTopics';
import { PERIODS, periodLabel } from '../reports/reportTypes';

// Примеры используют те же компоненты чтения, что и личный дневник.
// У истории нет доступа к черновикам, отправке ответов и оплате.
const entry = {
  event: 'Нет, но я согласилась. Полпрезентации переделала, а до своего эскиза так и не дошла. Опять за день ничего не сделала.',
  portrait_match_score: 82,
  portrait_match_explanation: `## Зеркало

Ты согласилась помочь, хотя у тебя уже были планы. Помнишь свой ответ в тесте?

Ты пишешь «ничего не сделала». А куда в этом «ничего» делись два часа работы над презентацией?

## Мои предположения

Может, Лене тебе легче сказать «давай потом», чем коллеге «я занята»?

## Могу предложить попробовать

Завтра оставь первые 15 минут на эскиз. А после открой рабочий чат.`,
  journey: {
    test_id: 21,
    step: 'Сначала 15 минут на свой эскиз. Потом открою рабочий чат.',
    check: 'Смогу ли я вечером спокойно закрыть ноутбук?',
    outcome: 'Стало легче',
  },
};

const reports = {
  week: {
    period_start: '2026-06-24', period_end: '2026-06-30', count: '5 записей',
    content: `## Что даёт силы

В среду и пятницу ты начала с эскизов. Вечером вышла гулять.

## Что забирает силы

В четверг ты до ночи правила чужие слайды.`,
  },
  month: {
    period_start: '2026-06-01', period_end: '2026-06-30', count: '18 записей',
    content: `## Что даёт силы

В 6 из 8 дней с утренними эскизами ты вышла гулять.

## Что забирает силы

После утра в чате ты чаще работала допоздна.`,
  },
};

export function TestResult() {
  return <>
    <p>Вы готовы пожертвовать своим свободным временем, чтобы помочь коллеге, который не справляется с работой?</p>
    <div className="story-answer">Ответ Ани <span><Check size={15} /> Да</span></div>
    <ResultContent variant="document" contents={false} clayHeadings testResult
      content={'## Результат по 20 ответам\n\nТы часто соглашаешься помочь, даже если придётся отложить свои дела.'} />
  </>;
}

export function Note() {
  return <>
    <strong>{diaryTopic(entry.journey.test_id).question}</strong>
    <div className="story-note">
      <PenLine size={17} />
      <ResultContent content={entry.event} contents={false} compact variant="entry" />
    </div>
  </>;
}

export function Reply() {
  return <EntryGame entry={entry} />;
}

function Switcher({ label, options, value, onChange }) {
  return <div className="ui-segmented story-switch" role="group" aria-label={label}>
    {options.map(([id, name]) => <button key={id} type="button" aria-pressed={id === value}
      onClick={() => onChange(id)}>{name}</button>)}
  </div>;
}

export function Step() {
  const [view, setView] = useState('plan');
  return <>
    <Switcher label="Шаг Ани" options={[['plan', 'Мой шаг'], ['done', 'Как прошло']]}
      value={view} onChange={setView} />
    {view === 'plan' ? <div className="journey-step">
      <p>{entry.journey.step}</p>
      <strong>Что проверить после</strong>
      <p>{entry.journey.check}</p>
    </div> : <>
      <Reflection entry={entry} />
      <p>«В шесть закрыла ноутбук и пошла гулять. Почта подождёт».</p>
    </>}
  </>;
}

export function Report() {
  const [period, setPeriod] = useState('month');
  const report = reports[period];
  return <>
    <div className="story-report-head">
      <h4>Отчёт «Энергия»</h4>
      <p className="story-period">{report.count}</p>
    </div>
    <Switcher label="Период отчёта" options={PERIODS.filter(([id]) => id in reports)}
      value={period} onChange={setPeriod} />
    <p className="story-period story-dates">{periodLabel(report)}</p>
    <ResultContent content={report.content} contents={false} variant="document" clayHeadings />
  </>;
}
