import { useRef } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronRight, Plus } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useProfile } from '../../context/profile';
import { formatDay } from '../reports/reportTypes';
import { EmberButton } from './EmberLinks';
import { CardIcon, Meter } from './WeekMeter';
import useWeekGoal from './useWeekGoal';
import { WeekReports } from './WeekReports';
import { entriesLabel, groupWeekDays, starsLabel } from './reportWeek';
import { standAttempts } from './standAttempts';
import { goalPreview, situationLabel, standDeck, standFirst, standLevels, standObservation, standPriority, weekCards, weekPrompt } from './weekCards';
import dayIcon from '../../assets/reports/memory-calendar.webp';
import star from '../../assets/ember/star.webp';
import diaryFace from '../../assets/intro/diary-curious.webp';
import diarySmile from '../../assets/intro/diary-joy.webp';
import ember from '../../assets/ember/still.webp';
import emberJoy from '../../assets/ember/joy.webp';

const sections = [['overview', 'Обзор'], ['steps', 'Шаги'], ['reports', 'Отчёты']];
const stand = import.meta.env.BASE_URL === '/test/';

function WeekEvents({ week, today, onGo, onEntry }) {
  const write = () => onGo({ tab: 'diary', date: today, compose: true });
  return <section className="week-events">
    <div className="week-heading">
      <ClayText as="h3" text="События недели" />
      <button type="button" onClick={write}><Plus size={17} /> Запись</button>
    </div>
    <div className="ui-card week-timeline">
      {groupWeekDays(week).map(({ date, entries }) => (
        <div className="week-date-group" key={date}>
          <time dateTime={date} aria-label={formatDay(date)} className={date === today ? 'is-today' : ''}>
            {format(parseISO(date), 'EEEEEE', { locale: ru })}
            <b>{Number(date.slice(-2))}</b>
          </time>
          <div>
            {entries.map(entry => <button type="button" className="ui-row" key={entry.id} onClick={() => onEntry(entry)}>
              <span>
                <b>{situationLabel(entry)}</b>
                {entry.event && <span className="week-excerpt">{entry.event}</span>}
                {entry.journey?.step && <small>{entry.journey.outcome || 'Задание принято'}</small>}
              </span>
              <ChevronRight size={16} />
            </button>)}
          </div>
        </div>
      ))}
    </div>
  </section>;
}

function WeekPrompt({ week, today, open, onGo }) {
  const { profile } = useProfile();
  const card = weekPrompt(weekCards(week, profile, today));
  const pair = card.id.startsWith('pair-') || card.id === 'energy';
  const write = () => onGo({
    tab: 'diary', date: today, compose: true, card: card.id, question: card.question, focus: card.focus,
  });
  return <button className="week-prompt" type="button"
    onClick={pair ? () => open('cards', { cardId: card.id }) : write}>
    <img alt="" src={pair ? diarySmile : diaryFace} width="70" height="80" />
    <span>
      <small>{pair ? card.dates.map(formatDay).join(' · ') : card.id === 'day' ? 'Вопрос дня' : card.title}</small>
      <b>{pair ? card.context : card.question}</b>
      <span className="week-next">{pair ? 'Сравнить записи' : 'Ответить в дневнике'} <ChevronRight size={14} /></span>
    </span>
  </button>;
}

function WeekOverview({ week, today, links, open, hasStep, onStep, onGo, onEntry }) {
  const hasLink = links.cards.length > 0;
  return <>
    <section className="ui-card week-highlight">
      {hasLink ? <EmberButton links={links} open={open} />
        : <WeekPrompt week={week} today={today} open={open} onGo={onGo} />}
      <div className="week-footer">
        <button type="button" aria-haspopup="dialog" onClick={() => open('cards')}>
          <CardIcon />Карта дня
        </button>
        <button type="button" onClick={onStep}>
          <img src={star} width="21" height="21" alt="" />{hasStep ? 'Как прошёл шаг?' : 'Маленький шаг'}
        </button>
      </div>
    </section>
    {!hasLink && <EmberButton links={links} open={open} />}
    {week.length ? <WeekEvents week={week} today={today} onGo={onGo} onEntry={onEntry} />
      : <section className="ui-card week-empty">
        <ClayText as="h3" text="С чего начать?" />
        <p>Запиши один момент дня. Здесь появятся события за последние семь дней, а Огонёк поищет связи между ними.</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={() => open('sample')}>Посмотреть неделю Ани</button>
      </section>}
  </>;
}

function StandOverview({ week, today, links, open, onGo, onEntry, onStep, onPath, pending, task, attempts, log, suggestion }) {
  const { profile } = useProfile();
  const { type, goal, isPremium } = useWeekGoal(week);
  const done = standLevels(profile, week, log, isPremium);
  const deck = standDeck(week, profile, today);
  const card = standFirst(deck, today);
  const observation = standObservation(deck);
  const priority = week.some(standPriority);
  const hint = goalPreview(type.id, week).question;
  const write = () => onGo({
    tab: 'diary', date: today, compose: true, card: card.id, question: card.question, focus: card.focus,
  });
  const win = attempts || done[3] || priority;
  const title = done.every(Boolean) ? 'Все 5 уровней пройдены!' : done[3] ? 'Неделя собрана!'
    : attempts ? (attempts === 1 ? 'Есть звезда за попытку!' : 'За попытки — ' + starsLabel(attempts) + '!')
      : priority ? 'Главное отмечено!' : week.length ? 'За неделю — ' + entriesLabel(week.length) : done[0] ? 'Тест пройден!' : 'Давай знакомиться!';
  function next() {
    if (pending || task) return [pending?.journey?.step || task?.action, 'Как прошёл шаг?', onStep];
    if (!done[0]) return ['Выбери тему, чтобы получить вопрос для дневника.', 'Выбрать тест', () => onGo({ tab: 'tests' })];
    if (!week.length) return [card.question, 'Записать ответ', write];
    if (suggestion && !attempts) return [suggestion.suggestion.step, 'К заданию в записи', () => onEntry(suggestion)];
    if (!done[2]) return ['Попробуй один шаг. Звезда за любой итог.', 'Выбрать шаг', onStep];
    if (goal.remaining) return [hint, 'Записать для сравнения', () => onGo({
      tab: 'diary', date: today, card: 'report-' + type.id, compose: true, question: hint,
    })];
    if (goal.lock) return ['Для отчёта «' + type.shortTitle + '» нужен тест в каждой категории.', goal.lock.action, () => onGo(goal.lock.target)];
    if (done[4]) return ['Сравним события недели?', 'Открыть отчёты', () => onGo({ tab: 'reports', section: 'reports' })];
    if (goal.missing) return ['На отчёт не хватает листиков · ' + goal.missing, 'Как получить листики', () => onGo({ tab: 'profile', page: 'bonuses' })];
    return ['Хочешь посмотреть, что получилось?', 'К отчёту «' + type.shortTitle + '»',
      () => onGo({ tab: 'reports', section: 'reports', type: type.id, period: 'week' })];
  }
  const [text, action, handle] = next();
  return <>
    <article className="ui-card stand-week-voice">
      <div className="stand-week-say" aria-live="polite">
        <picture>{!!win && <source media="(prefers-reduced-motion: reduce)" srcSet={ember} />}
          <img alt="Огонёк" src={win ? emberJoy : ember} width="76" height="76" />
        </picture>
        <div><h3>{title}</h3>{observation && <p>{observation}</p>}</div>
      </div>
      <p>{text}</p>
      <button type="button" className="ui-button ui-button--primary" onClick={handle}>{action}<ChevronRight size={17} /></button>
      <div className="week-footer">
        <button type="button" onClick={() => onPath('levels')}>Уровни · {done.filter(Boolean).length}/5</button>
        <button type="button" onClick={() => onGo({ tab: 'reports', section: 'reports' })}>Мои отчёты</button>
      </div>
    </article>
    <section className="ui-card week-highlight stand-week-draw">
      <button className="week-prompt" type="button" aria-haspopup="dialog" onClick={() => open('cards')}>
        <img alt="" src={dayIcon} width="64" height="64" />
        <span><b>Карта дня</b>
          <span className="week-next">События за сегодня <ChevronRight size={14} /></span></span>
      </button>
      {week.length > 0 && <button className="week-prompt" type="button" onClick={write}>
        <img alt="" src={diaryFace} width="70" height="80" />
        <span><small>Вопрос недели</small><b>{card.question}</b>
          <span className="week-next">Ответить в дневнике <ChevronRight size={14} /></span></span>
      </button>}
      <EmberButton links={links} open={open} />
    </section>
    {week.length > 0 && <WeekEvents week={week} today={today} onGo={onGo} onEntry={onEntry} />}
  </>;
}

function WeekSteps({ outcomes, steps, count, today, pending, task, onCheck, onEntry, onPath, onGo, suggestion, canClarify }) {
  return <>
    {pending && <section className="ui-card week-task">
      <ClayText as="h3" text="Задание дневника" />
      <p>{pending.journey?.step}</p>
      <button type="button" className="ui-button ui-button--primary" onClick={onCheck}>Как прошло задание?</button>
    </section>}
    <section className="ui-card week-actions">
      {stand && !pending && !task && suggestion && <button type="button" className="ui-row" onClick={() => onEntry(suggestion)}>
        <img src={ember} alt="" width="42" height="42" />
        <span><b>Что попробовать</b><small>{suggestion.suggestion.step}</small></span><ChevronRight size={16} />
      </button>}
      {(!stand || !pending || task) && <button type="button" className="ui-row" onClick={() => onPath('steps')}>
        <img src={star} alt="" width="34" height="34" />
        <span><b>{stand && task ? 'Как прошёл шаг?' : 'Маленький шаг'}</b><small>{task?.action || 'Выбрать, что попробовать сегодня'}</small></span>
        <ChevronRight size={16} />
      </button>}
      {stand && canClarify && <button type="button" className="ui-row" onClick={() => onGo({
        tab: 'reports', section: 'reports', type: 'values', period: 'week',
      })}>
        <img src={diarySmile} alt="" width="34" height="40" />
        <span><b>Уточнить приоритет</b><small>Что было важнее всего?</small></span><ChevronRight size={16} />
      </button>}
      <button type="button" className="ui-row" onClick={() => onPath('levels')}>
        <img src={diaryFace} alt="" width="34" height="40" />
        <span><b>Мои 5 уровней</b><small>Путь от первого теста до отчёта</small></span>
        <ChevronRight size={16} />
      </button>
    </section>
    <section className="ui-card week-attempts">
      <ClayText as="h3" text={count ? starsLabel(count) + ' за неделю' : 'Первая звезда'} />
      <p className="ui-secondary">Отметь, как прошёл шаг. Звезда за попытку появится при любом результате.</p>
      {outcomes.map(entry => <button type="button" key={entry.id} className="ui-row" onClick={() => onEntry(entry)}>
        <span><small>{formatDay(entry.journey.finished_on || entry.journey.attempted_on || entry.date)} · {stand ? 'Открыть запись' : 'Из дневника'}</small>
          <b>{entry.journey.step}</b><span className="week-result"><img src={star} width="20" height="20" alt="" />{entry.journey.outcome}</span>
        </span><ChevronRight size={16} />
      </button>)}
      {steps.map((row, i) => stand && row.entryId ? (
        <button key={'entry-' + row.entryId} type="button" className="ui-row" disabled={!row.entry}
          onClick={() => onEntry(row.entry)}>
          <span><small>{formatDay(row.day)} · {row.entry ? 'Открыть запись' : 'Записи нет на этой неделе'}</small>
            <b>{row.action}</b><span className="week-result"><img src={star} width="20" height="20" alt="" />{row.outcome}</span>
          </span>{row.entry && <ChevronRight size={16} />}
        </button>
      ) : <button key={row.day + '-' + i} type="button" className="ui-row" onClick={() => onGo({
        tab: 'diary', date: today, compose: true, card: 'habit-' + row.day + (stand ? '-' + i : ''),
        question: 'Твой шаг «' + row.action + '». ' + row.outcome + '. Что произошло?',
      })}>
        <span><small>{formatDay(row.day)} · Добавить в дневник</small>
          <b>{row.action}</b><span className="week-result"><img src={star} width="20" height="20" alt="" />{row.outcome}</span>
        </span><ChevronRight size={16} />
      </button>)}
      {stand ? steps.some(row => !row.entryId) && <p className="ui-muted">Шаги с пометкой «Добавить в дневник» пока только на устройстве.</p>
        : steps.length > 0 && <p className="ui-muted">Маленькие шаги хранятся на устройстве. Чтобы учесть их в отчёте, добавь их в дневник.</p>}
    </section>
  </>;
}

export default function WeekDetails({ data, today, links, pending, task, section = 'overview', onSection,
  open, onPath, onEntry, onCheck, onGo, type, onSelect, log }) {
  const header = useRef(null);
  const { rows, count: attempts } = stand ? standAttempts(data)
    : { rows: data.steps, count: data.outcomes.length + data.steps.length };
  const hasStep = Boolean(pending || task);
  const suggestion = stand && data.week.find(e => e.suggestion?.step && e.version && e.portrait_match_score >= 0
    && Number.isFinite(e.portrait_match_score) && !e.journey?.step);
  function select(key) {
    header.current.scrollIntoView({ block: 'nearest' });
    onSection(key);
  }
  return <>
    <div className="week-panel clay-raised-sm" ref={header}><Meter data={data} today={today}
      onGo={onGo} onReports={section === 'reports' ? null : stand ? () => select('reports') : () => onGo({ tab: 'reports', section: 'reports' })} /></div>
    <div className="ui-segmented week-sections" role="group" aria-label="Раздел недели">
      {sections.map(([key, title]) => <button type="button" key={key} aria-pressed={section === key}
        onClick={() => select(key)}>
        {title}
        {key === 'steps' && hasStep && <span className="week-notice" role="img" aria-label="Есть задание" />}
        {key === 'steps' && (stand || !hasStep) && attempts > 0 && <span className="week-earned" role="img" aria-label={starsLabel(attempts)}>
          <img alt="" src={star} width="17" height="17" />{attempts}
        </span>}
      </button>)}
    </div>
    {section === 'overview' && (stand ? <StandOverview week={data.week} today={today} links={links} open={open}
      onStep={pending ? onCheck : () => onPath('steps')} onGo={onGo} onEntry={onEntry} onPath={onPath}
      pending={pending} task={task} attempts={attempts} suggestion={suggestion} log={log} />
      : <WeekOverview week={data.week} today={today} links={links} open={open}
        hasStep={hasStep} onStep={pending ? onCheck : () => onPath('steps')} onGo={onGo} onEntry={onEntry} />)}
    {section === 'steps' && <WeekSteps outcomes={data.outcomes} steps={rows} count={attempts} today={today} pending={pending} task={task}
      onCheck={onCheck} onEntry={onEntry} onPath={onPath} onGo={onGo} suggestion={suggestion}
      canClarify={stand && data.week.some(e => !e.journey?.priority?.value && (e.portrait_match_score ?? 0) >= 0)} />}
    {section === 'reports' && <WeekReports type={type} onSelect={onSelect} data={data} today={today} onGo={onGo} open={open} />}
  </>;
}
