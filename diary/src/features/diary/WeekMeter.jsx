import { useEffect, useState } from 'react';
import { Check, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import { entriesLabel, weekRange } from './reportWeek';
import spark from '../../assets/ember/spark.webp';
import idle from '../../assets/ember/idle.webp';
import joy from '../../assets/ember/joy.webp';
import still from '../../assets/ember/still.webp';
import star from '../../assets/ember/star.webp';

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

export function Meter({ data, today }) {
  const { week, outcomes, remaining, steps } = data;
  const count = week.length;
  const hint = !remaining ? `${entriesLabel(count)} · цель достигнута`
    : today ? `Цель — ${entriesLabel(FEW_ENTRIES)} за 7 дней`
      : count ? `Ещё ${entriesLabel(remaining)} до цели` : 'Добавь первую запись';
  return <span className="week-meter">
    <Flame key={count + '-' + outcomes.length} empty={!count} celebrate={steps.length > 0 || outcomes.length > 0 || (!!today && count > 0)} />
    <span className="week-meter__body">
      <span className="week-meter__title">
        <ClayText text={today ? weekRange(data.start, today) : 'Моя неделя'} />
        {!today && <ChevronRight size={17} />}
      </span>
      <span className="week-meter__line">
        <span className="week-track" role="progressbar" aria-label="Записи за последние семь дней"
          aria-valuemax={FEW_ENTRIES} aria-valuenow={Math.min(count, FEW_ENTRIES)}
          aria-valuetext={`${entriesLabel(count)}, цель — ${FEW_ENTRIES}`}>
          {Array.from({ length: FEW_ENTRIES }, (_, i) =>
            <span className="clay-pressed" key={i}>
              {i < count && <i />}
              {i < outcomes.length && <img src={star} alt="" />}
            </span>)}
        </span>
        <b>{remaining ? `${count} / ${FEW_ENTRIES}` : <Check size={18} />}</b>
      </span>
      <span className="week-meter__hint">{hint}</span>
    </span>
  </span>;
}

export function CardIcon() {
  return <span className="day-card-icon" aria-hidden="true"><img src={star} alt="" /></span>;
}
