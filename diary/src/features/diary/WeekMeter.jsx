import { useEffect, useState } from 'react';
import { Check, ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { analysisTestProgress, useProfile } from '../../context/profile';
import { FEW_ENTRIES } from '../reports/reportHelpers';
import { entriesLabel, starsLabel, weekRange } from './reportWeek';
import { standAttempts } from './standAttempts';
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

function StandReports({ week }) {
  const { profile } = useProfile();
  const { covered, total } = analysisTestProgress(profile);
  const marked = week.some(entry => entry.journey?.priority?.value && (entry.portrait_match_score ?? 0) >= 0);
  const tested = total > 0 && covered === total;
  return <span className="stand-week-reports" style={{ gridColumn: '1 / -1', display: 'grid', gap: 5,
    padding: '0 0 7px 10px', fontSize: 'clamp(14px, 4cqi, 16px)', textAlign: 'left' }}>
    <span><b>Мои ценности</b> · {marked ? 'приоритет отмечен' : 'отметь один приоритет'}</span>
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <span style={{ textWrap: 'balance' }}><b>4 отчёта</b> · {tested ? (week.length ? 'все категории пройдены' : 'добавь запись')
        : 'по тесту в каждой категории'}</span>
      {total > 0 && <b aria-label={`Пройдено категорий тестов ${covered} из ${total}`}
        style={{ borderRadius: 16, padding: '4px 10px', whiteSpace: 'nowrap', background: 'var(--ui-track)' }}>
        {covered} / {total}
      </b>}
    </span>
  </span>;
}

export function Meter({ data, today }) {
  const { week, outcomes, remaining, steps } = data;
  const count = week.length;
  const stand = import.meta.env.BASE_URL === '/test/';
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
      <span className="week-meter__line">
        <span className="week-track" role="progressbar" aria-label="Записи за последние семь дней"
          aria-valuemax={FEW_ENTRIES} aria-valuenow={Math.min(count, FEW_ENTRIES)}
          aria-valuetext={`${entriesLabel(count)}, цель — ${FEW_ENTRIES}` + (stand && stars ? ', ' + starsLabel(stars) : '')}>
          {Array.from({ length: FEW_ENTRIES }, (_, i) =>
            <span className="clay-pressed" key={i}>
              {i < count && <i />}
              {i < stars && <img src={star} alt="" />}
            </span>)}
        </span>
        <b>{remaining ? `${count} / ${FEW_ENTRIES}` : <Check size={18} />}</b>
      </span>
      <span className="week-meter__hint">{stand
        ? remaining ? `${entriesLabel(FEW_ENTRIES)} для сравнения` : `${entriesLabel(count)} для сравнения · цель достигнута`
        : hint}{stand && stars > FEW_ENTRIES && ' · ' + starsLabel(stars)}</span>
    </span>
    {stand && today && <StandReports week={week} />}
  </span>;
}

export function CardIcon() {
  return <span className="day-card-icon" aria-hidden="true"><img src={star} alt="" /></span>;
}
