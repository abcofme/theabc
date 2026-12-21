import ClayText from '../../components/ClayText';
import { ArrowRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import calendar from '../../assets/reports/memory-calendar.webp';
import './reports-banner.css';

export default function AnalysisPath({ onNavigate }) {
  const { navigate } = useAppNav();
  const openReports = () => {
    onNavigate?.();
    navigate({ tab: 'profile', section: 'reports' });
  };

  return (
    <section className="reports-banner clay-raised">
      <header className="reports-banner__header">
        <h2 className="text-xl leading-6 font-semibold text-balance">
          <ClayText text="Что ускользает из памяти?" />
        </h2>
        <img className="reports-banner__art" src={calendar} alt="" width="480" height="480" draggable="false" />
      </header>
      <div className="reports-banner__body">
        <p className="text-pretty leading-6">
          Одна ссора может затмить целый месяц. А сколько раз за это время тебе удалось спокойно договориться?
        </p>
        <p className="ui-secondary mt-3 text-pretty reports-banner__explanation">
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
