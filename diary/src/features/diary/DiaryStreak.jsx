import { BalanceLeaf, Check, Flame } from '../../components/ClayIcon';
import { daysLabel, formatLeaves, streakProgress } from './utils';
import './diary-streak.css';

export default function DiaryStreak({ streak, bonuses }) {
  if (!streak) return null;
  const { days, best, today } = streak;
  const { rewards, next, hint } = streakProgress(days, bonuses);

  return (
    <details className="diary-streak ui-disclosure clay-raised-sm">
      <summary>
        <Flame size={26} />
        <span className="flex-1 min-w-0">
          <strong className="block">{days ? `${daysLabel(days)} подряд` : 'Начни серию записей'}</strong>
          <span className="ui-secondary">{hint}</span>
        </span>
        {next && <span className="diary-streak__reward">
          <span aria-hidden="true">+{next.amount.toLocaleString('ru-RU')}</span>
          <BalanceLeaf size={17} />
          <span className="sr-only">+{formatLeaves(next.amount)}</span>
        </span>}
      </summary>
      <div className="diary-streak__body">
        <p className="font-semibold">
          {today ? 'Сегодняшний день засчитан' : days ? 'Продолжи серию сегодня' : 'Пиши в дневник каждый день'}
        </p>
        <p className="ui-secondary mt-1">
          Для серии достаточно одной новой записи в день, даже если ты пишешь о прошлом.
          После пропуска серия начинается заново.
        </p>
        {best > 0 && <p className="mt-2">Твой рекорд — <strong>{daysLabel(best)}</strong></p>}
        {rewards.length > 0 && <>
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
          <p className="ui-muted">Каждый бонус начисляется один раз. При пропуске листики сохраняются.</p>
        </>}
      </div>
    </details>
  );
}
