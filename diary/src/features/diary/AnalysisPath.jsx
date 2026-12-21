import ClayText from '../../components/ClayText';
import { ArrowRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import headerVine from '../../assets/profile/header-vine-handmade.webp';

// Примеры вопросов к отчётам меняются по дням и не зависят от текста записи.
const questions = [
  'Почему мне трудно сказать «нет»?',
  'Какие разговоры дают мне силы?',
  'Почему я молчу, когда мне обидно?',
  'За что я себя хвалю?',
];

export default function AnalysisPath({ day, onNavigate }) {
  const { navigate } = useAppNav();
  const question = questions[(Number(day.slice(-2)) - 1) % questions.length];
  const openReports = () => {
    onNavigate?.();
    navigate({ tab: 'profile', section: 'reports' });
  };

  return (
    <section className="ui-card vine-card">
      <img className="vine-card__vine" src={headerVine} alt="" aria-hidden="true" width="512" height="512" draggable="false" />
      <div className="vine-card__content">
        <h2 className="text-xl leading-6 font-semibold pr-16 text-balance">
          <ClayText text={question} />
        </h2>
        <p className="ui-secondary mt-2 text-pretty">
          Отчёты учитывают твои записи и результаты тестов.
        </p>
        <button type="button" onClick={openReports} className="ui-button ui-button--outline mt-4">
          К отчётам <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}
