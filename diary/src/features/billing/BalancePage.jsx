import { BalanceLeaf, Sparkles } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import Spinner from '../../components/Spinner';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { formatLeaves } from '../diary/utils';
import diary from '../../assets/bonuses/diary_answer.webp';
import report from '../../assets/bonuses/report_repeating_events.webp';
import portrait from '../../assets/bonuses/portrait.webp';
import compatibility from '../../assets/bonuses/compatibility.webp';

const features = [
  ['diary_answer', 'Ответ дневника', diary],
  ['report', 'Отчёт', report],
  ['portrait', 'Портрет личности', portrait],
  ['compatibility', 'Совместимость', compatibility],
];

export default function BalancePage({ onBack }) {
  const { profile } = useProfile();
  const { navigate } = useAppNav();
  const showBonuses = () => {
    onBack();
    navigate({ tab: 'profile', page: 'bonuses' });
  };
  const pending = profile?.bonuses?.filter(bonus => !bonus.done) ?? [];
  const firstTest = pending.find(bonus => bonus.first_test);

  return <Page title="Баланс" onBack={onBack}>
    {!profile ? <Spinner /> : <div className="ui-stack">
      <section className="ui-card text-center">
        <h3 className="flex items-center justify-center gap-2 text-2xl font-bold" aria-live="polite">
          <BalanceLeaf size={52} />
          <ClayText text={formatLeaves(profile.balance)} />
        </h3>
        {pending.length > 0 && <p className="ui-secondary mt-2">
          {firstTest ? `За первый тест получишь ${formatLeaves(firstTest.amount)}.`
            : 'Выполняй задания и получай листики.'}
        </p>}
        <button type="button" className="ui-button ui-button--primary mt-4" onClick={showBonuses}>
          <Sparkles size={22} />{pending.length ? 'Задания и бонусы' : 'Мои достижения'}
        </button>
      </section>
      <section className="ui-card">
        <h3 className="text-lg font-bold"><ClayText text="На что потратить" /></h3>
        <dl className="my-4 space-y-4 text-sm sm:text-base">
          {features.map(([key, title, art]) => (
            <div className="flex items-center justify-between gap-2" key={key}>
              <dt className="flex min-w-0 items-center gap-2">
                <img alt="" src={art} width="36" height="36" className="shrink-0" />
                <span className="min-w-0 break-words">{title}</span>
              </dt>
              <dd className="flex items-center gap-1 font-bold tabular-nums">
                <span aria-hidden="true">{profile.prices[key].toLocaleString('ru-RU')}</span>
                <BalanceLeaf size={20} />
                <span className="sr-only">{formatLeaves(profile.prices[key])}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="ui-muted">Если разбор не получится, листики вернутся на баланс.</p>
      </section>
    </div>}
  </Page>;
}
