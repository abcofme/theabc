import { ArrowRight, PenLine } from '../../components/ClayIcon';
import useWeekGoal from './useWeekGoal';
import { setJourney } from '../path/journey';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import { REPORT_TYPES, formatDay } from '../reports/reportTypes';
import { goalPreview, standPriority } from './weekCards';

export function GoalHint({ week }) {
  const { type, goal } = useWeekGoal(week);
  const { tests, missing, available } = goal;
  const progress = available ? 'можно собрать'
    : goal.lock ? 'тесты ' + tests.covered + '/' + tests.total : missing ? 'ещё ' + missing + ' лист.' : 'нужна запись';
  return <span>{type.shortTitle} · {progress}</span>;
}

export default function WeekGoal({ week, today, onGo, guides }) {
  const { type, goal, isPremium, freeAccess } = useWeekGoal(week);
  const { price, balance, missing, tests, lock, available } = goal;
  const { facts, question } = goalPreview(type.id, week);
  const write = () => onGo({ tab: 'diary', date: today, card: 'report-' + type.id, question, compose: true });
  const report = id => onGo({ tab: 'reports', section: 'reports', type: id, period: 'week' });
  const marked = week.some(standPriority);

  return <>
    <section className="ui-card stand-report-goal">
      <h3>Какой отчёт собираем?</h3>
      <div className="stand-goal-grid" role="group" aria-label="Цель недели">
        {REPORT_TYPES.filter(item => item.id !== 'values').map(item =>
          <button type="button" key={item.id} aria-pressed={type.id === item.id}
            onClick={() => setJourney({ reportGoal: item.id })}>
            <img src={guides[item.id].icon} width="44" height="44" alt="" />
            {item.shortTitle}
          </button>)}
      </div>
      <p>{type.subtitle}</p>
      <div className="stand-goal-counts" aria-live="polite">
        <span><b>{week.length}/{FEW_ENTRIES}</b>Записи</span>
        <span><b>{tests.covered}/{tests.total}</b>Категории</span>
        {!freeAccess && <span><b>{isPremium ? 'Premium' : (balance ?? '—') + '/' + (price ?? '—')}</b>{isPremium ? 'Включено' : 'Листики'}</span>}
      </div>
      <p className="ui-secondary">Нужна одна запись и по тесту в каждой категории. Пять записей за неделю помогут сравнить ситуации.</p>
      {lock && <button className="ui-button ui-button--primary" type="button" onClick={() => onGo(lock.target)}>
        {tests.nextCategory ? 'Тест · ' + tests.nextCategory : lock.action}<ArrowRight size={17} />
      </button>}
      {missing > 0 && <button className="ui-button ui-button--secondary" type="button" onClick={() => onGo({ tab: 'profile', page: 'bonuses' })}>
        Ещё листиков · {missing} <ArrowRight size={17} />
      </button>}
      {available && <button className="ui-button ui-button--primary" type="button" onClick={() => report(type.id)}>
        К отчёту «{type.shortTitle}» <ArrowRight size={17} />
      </button>}
      {facts.length > 0 && <div className="stand-goal-facts">
        <h4>Из твоих записей</h4>
        {facts.map(row => <p key={row.id}><time dateTime={row.date}>{formatDay(row.date)}</time> · {row.title}
          {row.detail && <b>{row.detail}</b>}</p>)}
      </div>}
      <button className="week-report-prompt" type="button" onClick={write}>
        {question}<b><PenLine size={16} />Ответить в дневнике</b>
      </button>
    </section>
    <div className="ui-card stand-week-values">
      <button type="button" className="week-option-toggle" onClick={() => week.length
        ? report('values') : onGo({ tab: 'diary', date: today, card: 'report-values', question: guides.values.question, compose: true })}>
        <img src={guides.values.icon} width="42" height="42" alt="" />
        <span><b>Мои ценности</b><small>{!freeAccess && 'Без листиков · '}{marked ? 'собрать отчёт' : week.length ? 'отметить приоритет' : 'сделать запись'}</small></span>
        <ArrowRight size={20} />
      </button>
    </div>
  </>;
}
