import { useEffect, useState } from 'react';
import { Check, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { GoalHint } from './WeekGoal';
import useWeekGoal from './useWeekGoal';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import { entriesLabel, starsLabel, weekRange } from './reportWeek';
import { standAttempts } from './standAttempts';
import { standPriority } from './weekCards';
import spark from '../../assets/ember/spark.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import still from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';
import dayIcon from '../../assets/reports/memory-calendar.webp';
import values from '../../assets/reports/my-values.webp';
import reports from '../../assets/bonuses/report_repeating_events.webp';

const stand = import.meta.env.BASE_URL === '/test/';
if (stand) import('./stand-week.css');

function Flame({ empty, celebrate }) {
  const [happy, setHappy] = useState(celebrate);
  useEffect(() => {
    if (!happy) return;
    const timer = setTimeout(() => setHappy(false), 2000);
    return () => clearTimeout(timer);
  }, [happy]);
  return <picture className="week-flame">
    <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
    <img alt="" width="90" height="90" draggable="false" src={happy ? joy : empty ? spark : idle} />
  </picture>;
}

function StandReports({ week, today, onGo, onReports }) {
  const { type, goal } = useWeekGoal(week);
  const { covered, total } = goal.tests;
  const marked = week.some(standPriority);
  const write = () => onGo({ tab: 'diary', date: today, compose: true });
  return <span className="stand-week-reports">
    <button type="button" onClick={!week.length ? write : () => onGo({
      tab: 'reports', section: 'reports', type: 'values', period: 'week',
    })}>
      <img src={values} alt="" width="34" height="34" />
      <span><b>Мои ценности</b><small>{!week.length ? 'Запись и приоритет' : marked ? 'Можно собрать' : 'Отметить приоритет'}</small></span>
      <ChevronRight size={16} />
    </button>
    <button type="button" onClick={onReports}>
      <img src={type.image || reports} alt="" width="34" height="34" />
      <span><b>{type.shortTitle}</b><small>{goal.status} · Сменить цель</small></span>
      {!goal.lock && total > 0 && <b aria-label={`Пройдено категорий тестов ${covered} из ${total}`}>{covered}/{total}</b>}
      <ChevronRight size={16} />
    </button>
  </span>;
}

function WeekTotals({ count, stars, detail }) {
  return <span className="week-meter__line stand-totals">
    {detail && <span className="week-track" role="progressbar" aria-label="Записи за последние семь дней"
      aria-valuemax={FEW_ENTRIES} aria-valuenow={Math.min(count, FEW_ENTRIES)}
      aria-valuetext={entriesLabel(count) + ', цель — ' + FEW_ENTRIES}>
      <span className="clay-pressed">
        <i style={{ width: Math.min(count / FEW_ENTRIES, 1) * 100 + '%' }} />
      </span>
    </span>}
    <span>{count ? entriesLabel(count) : 'Пока нет записей'}</span>
    {stars > 0 && <b aria-label={starsLabel(stars)}><img alt="" src={star} width="19" height="19" />{stars}</b>}
  </span>;
}

export function Meter({ data, today, onGo, onReports }) {
  const { week, outcomes, remaining, steps } = data;
  const count = week.length;
  const stars = stand ? standAttempts(data).count : outcomes.length;
  const hint = !remaining ? `${entriesLabel(count)} · цель достигнута`
    : today ? `Цель — ${entriesLabel(FEW_ENTRIES)} за 7 дней`
      : count ? `Ещё ${entriesLabel(remaining)} до цели` : 'Добавь первую запись';
  return <span className="week-meter">
    <Flame key={count + '-' + stars} empty={!count} celebrate={steps.length > 0 || stars > 0 || (!!today && count > 0)} />
    <span className="week-meter__body">
      <span className="week-meter__title">
        <ClayText text={today ? weekRange(data.start, today) : 'Моя неделя'} />
        {!today && <ChevronRight size={17} />}
      </span>
      {stand ? <WeekTotals count={count} stars={stars} detail={!!today} /> : <span className="week-meter__line">
        <span className="week-track" role="progressbar" aria-label="Записи за последние семь дней"
          aria-valuemax={FEW_ENTRIES} aria-valuenow={Math.min(count, FEW_ENTRIES)}
          aria-valuetext={`${entriesLabel(count)}, цель — ${FEW_ENTRIES}`}>
          {Array.from({ length: FEW_ENTRIES }, (_, i) =>
            <span className="clay-pressed" key={i}>
              {i < count && <i />}
              {i < stars && <img src={star} alt="" />}
            </span>)}
        </span>
        <b>{remaining ? `${count} / ${FEW_ENTRIES}` : <Check size={18} />}</b>
      </span>}
      {stand ? <span className="week-meter__hint stand-week-hint">
        {today ? <span>{remaining ? 'Ещё ' + entriesLabel(remaining) + ' для сравнения' : entriesLabel(count) + ' для сравнения'}</span>
          : <GoalHint week={week} />}
      </span> : <span className="week-meter__hint">{hint}</span>}
    </span>
    {stand && today && onReports && <StandReports week={week} today={today} onGo={onGo} onReports={onReports} />}
  </span>;
}

export function CardIcon() {
  if (stand) return <img src={dayIcon} alt="" width="30" height="30" draggable="false" />;
  return <span className="day-card-icon" aria-hidden="true"><img src={star} alt="" /></span>;
}
