import ClayText from '../../components/ClayText';
import { ArrowRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import headerVine from '../../assets/profile/header-vine-handmade.webp';

export default function AnalysisPath({ onNavigate }) {
  const { navigate } = useAppNav();
  const openReports = () => {
    onNavigate?.();
    navigate({ tab: 'profile', section: 'reports' });
  };

  return (
    <section className="ui-card vine-card">
      <img className="vine-card__vine" src={headerVine} alt="" aria-hidden="true" width="512" height="512" draggable="false" />
      <div className="vine-card__content">
        <h2 className="text-xl leading-6 font-semibold pr-16 text-balance min-h-12">
          <ClayText text="Что ускользает из памяти?" />
        </h2>
        <p className="mt-3 text-pretty leading-6">
          Одна ссора может затмить целый месяц. А сколько раз за это время тебе удалось спокойно договориться?
        </p>
        <p className="ui-secondary mt-3 text-pretty">
          Отчёты сравнивают твои записи и показывают, как ты реагируешь в разных ситуациях.
          Так легче увидеть себя целиком.
        </p>
        <button type="button" onClick={openReports} className="ui-button ui-button--primary mt-4">
          Открыть отчёты <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}
