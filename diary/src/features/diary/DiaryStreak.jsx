import { BalanceLeaf, Check } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import flame from '../../assets/progress/flame.webp';
import medal from '../../assets/bonuses/report_competence.webp';
import { daysLabel, formatLeaves, streakProgress } from './utils';
import './diary-streak.css';

function StreakMeter({ days, goal }) {
  // Короткие серии показываем по дням, длинные — одной полосой.
  const fills = goal <= 7
    ? Array.from({ length: goal }, (_, i) => i < days ? 100 : 0)
    : [Math.min(days / goal, 1) * 100];
  return (
    <span className="diary-streak__meter">
      {fills.map((fill, index) => (
        <span key={index} className="clay-pressed">
          <span style={{ width: `${fill}%` }} />
        </span>
      ))}
    </span>
  );
}

export default function DiaryStreak({ streak, bonuses }) {
  if (!streak) return null;
  const { days, best, today } = streak;
  const { rewards, next, hint } = streakProgress(days, bonuses);
  const completed = !next && rewards.length > 0;
  const goal = next?.streak_days;
  const status = completed || (next && days >= goal) ? hint
    : today ? 'Сегодня засчитано' : days ? 'Продолжи сегодня' : 'Начни сегодня';

  return (
    <details className="diary-streak ui-disclosure clay-raised-sm">
      <summary>
        <span className="diary-streak__mascot">
          <img key={days} src={flame} alt="" draggable="false" width="72" height="72" />
          {today && <span className="diary-streak__check"><Check size={14} /></span>}
        </span>
        <span className="diary-streak__progress" aria-hidden="true">
          <span className="diary-streak__label">
            <ClayText text="Серия" />
            <span>{next && days < goal ? `${days} / ${goal}` : daysLabel(days)}</span>
          </span>
          {next && <StreakMeter days={days} goal={goal} />}
        </span>
        {next && <span className="diary-streak__reward" aria-hidden="true">
          +{next.amount} <BalanceLeaf size={20} />
        </span>}
        {completed && <img className="diary-streak__medal" src={medal} alt="" width="40" height="40" draggable="false" />}
        <span className="sr-only">
          Серия записей, {daysLabel(days)}. {hint}{next && `, +${formatLeaves(next.amount)}`}
        </span>
      </summary>
      <div className="diary-streak__body">
        <div className="diary-streak__status">
          <strong>{status}</strong>
          {best > 0 && <span>Рекорд — {daysLabel(best)}</span>}
        </div>
        {rewards.length > 0 && (
          <ul className="diary-streak__steps" aria-label="Бонусы за серию">
            {rewards.map(reward => (
              <li key={reward.kind} data-next={next === reward || undefined} data-done={reward.done || undefined}>
                <span>{daysLabel(reward.streak_days)}</span>
                <span className="diary-streak__amount">
                  {reward.done && <Check size={14} />}
                  <span aria-hidden="true">+{reward.amount}</span>
                  <span className="sr-only">{reward.done ? 'Получено' : 'Бонус'} {formatLeaves(reward.amount)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="ui-secondary">
          Пиши каждый день. После пропуска серия начнётся заново. {rewards.length > 0 && 'Бонусы разовые.'}
        </p>
      </div>
    </details>
  );
}
