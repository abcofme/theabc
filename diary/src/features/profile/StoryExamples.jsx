import { useState } from 'react';
import { Check, PenLine } from '../../components/ClayIcon';
import ResultContent from '../../components/ResultContent';
import EntryGame from '../diary/EntryGame';
import { matchTests, themes, totalQuestions } from '../diary/picker';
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

function Score({ label, score }) {
  return <div className="story-score">
    <strong>{label} · {score} из 5</strong>
    <div aria-hidden="true">{[1, 2, 3, 4, 5].map(n => <span key={n} data-lit={n <= score} />)}</div>
  </div>;
}

export function Pause() {
  const [view, setView] = useState('after');
  const before = view === 'before';
  return <>
    <Switcher label="Напряжение Ани" options={[['before', 'До паузы'], ['after', 'После паузы']]}
      value={view} onChange={setView} />
    <Score label="Напряжение" score={before ? 5 : 3} />
    {before ? <div className="story-note">«Три просьбы в чате. Боюсь, что всех подведу, если не отвечу сегодня».</div>
      : <><strong>Что заметил дневник</strong>
        <p>Напряжение снизилось с 5 до 3. Ты решила ответить утром. А что тебе самой хотелось бы успеть завтра?</p></>}
  </>;
}

// Проигрываем выбор Ани на тех же вопросах, что и в подборе теста.
function careerAnswers() {
  const theme = themes.find(item => item.ids.includes(4));
  const catalog = theme.ids.map(id => ({ id }));
  const history = [];
  while (history.length < totalQuestions) {
    const { question } = matchTests(theme, history, catalog);
    const index = question.options.findIndex(answer => answer.ids.includes(4));
    history.push({ question, index });
  }
  return history.map(({ question, index }) => ({ title: question.title, answer: question.options[index].label }));
}

const answers = careerAnswers();

export function Career() {
  const [index, setIndex] = useState(answers.length);
  const current = answers[index];
  return <>
    <Switcher label="Путь к профессии" options={[['quiz', 'Ответы Ани'], ['result', 'Результат']]}
      value={current ? 'quiz' : 'result'} onChange={id => setIndex(id === 'quiz' ? 0 : answers.length)} />
    {current ? <>
      <strong>{index + 1} из {answers.length} · {current.title}</strong>
      <div className="story-note">«{current.answer}»</div>
      <button className="ui-button ui-button--outline" type="button" onClick={() => setIndex(index + 1)}>
        {index + 1 === answers.length ? 'К результату теста' : 'Следующий ответ'}
      </button>
    </> : <>
      <p className="story-period">Тест Холланда</p>
      <ResultContent variant="document" contents={false} clayHeadings testResult
        content={'## Аналитик-творец\n\nТебе нравится разбираться в сложном и объяснять это через образы. Попробуй нарисовать схему для следующей презентации.'} />
    </>}
  </>;
}

export function TestResult() {
  const [view, setView] = useState('answer');
  return <>
    <Switcher label="Тест о помощи другим" options={[['answer', 'Вопрос'], ['result', 'Результат']]}
      value={view} onChange={setView} />
    {view === 'answer' ? <>
      <p>Вы готовы пожертвовать своим свободным временем, чтобы помочь коллеге, который не справляется с работой?</p>
      <div className="story-answer">Ответ Ани <span><Check size={15} /> Да</span></div>
    </> : <ResultContent variant="document" contents={false} clayHeadings testResult
      content={'## Результат по 20 ответам\n\nТы часто соглашаешься помочь, даже если придётся отложить свои дела.'} />}
  </>;
}

export function Note() {
  const [view, setView] = useState('note');
  return <>
    <Switcher label="Запись Ани" options={[['prompt', 'Вопрос дневника'], ['note', 'Ответ Ани']]}
      value={view} onChange={setView} />
    {view === 'prompt' ? <strong>{diaryTopic(entry.journey.test_id).question}</strong> :
    <div className="story-note">
      <PenLine size={17} />
      <ResultContent content={entry.event} contents={false} compact variant="entry" />
    </div>}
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
      <div className="story-answer">Шаг сделан <span><Check size={15} /> {entry.journey.outcome}</span></div>
      <p>«В шесть закрыла ноутбук и пошла гулять. Почта подождёт».</p>
    </>}
  </>;
}

export function Sleep() {
  const [view, setView] = useState('morning');
  return <>
    <Switcher label="Ночь Ани" options={[['night', 'Вечер'], ['morning', 'Утро']]}
      value={view} onChange={setView} />
    {view === 'night' ? <>
      <strong>К чему можно вернуться уже завтра?</strong>
      <div className="story-note">«К письму клиенту. Идею для схемы я записала. Остальное подождёт».</div>
    </> : <>
      <Score label="Как спалось?" score={4} />
      <div className="story-note">«Я заметила, что мне легче заснуть в те дни, когда утром даю себе отдохнуть, а вечером оставляю дела на завтра в дневнике».</div>
    </>}
  </>;
}

export function Values() {
  const [view, setView] = useState('talk');
  return <>
    <Switcher label="Ценности Ани" options={[['report', 'Отчёт'], ['talk', 'Разговор']]}
      value={view} onChange={setView} />
    {view === 'report' ? <ResultContent variant="document" contents={false} clayHeadings
      content={'## Близость и творчество\n\nВ записях о самых тёплых встречах ты часто рисуешь, а близкий человек рядом делится чем-то важным. Какие ещё встречи хочется провести так?'} />
      : <>
        <strong>Как тебе комфортнее общаться?</strong>
        <div className="story-note">«Лен, я соскучилась. В большой компании я теряюсь. Давай лучше погуляем вдвоём? Хочу услышать, как ты съездила».</div>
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
