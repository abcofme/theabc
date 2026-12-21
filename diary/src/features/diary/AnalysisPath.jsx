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
        <h2>
          <ClayText text="Что ускользает" />{' '}
          <ClayText className="reports-banner__accent" text="из памяти?" />
        </h2>
        <img className="reports-banner__art" src={calendar} alt="" width="480" height="480" draggable="false" />
      </header>
      <div className="reports-banner__body">
        <p>
          Одна ссора может затмить целый месяц. <span className="whitespace-nowrap">А сколько раз</span> за это время тебе удалось спокойно договориться?
        </p>
        <p className="reports-banner__explanation">
          Отчёты сравнивают твои записи и показывают, как ты реагируешь в разных ситуациях.
          {' '}<strong>Так легче увидеть себя целиком.</strong>
        </p>
        <button type="button" onClick={openReports} className="ui-button ui-button--primary">
          Открыть отчёты <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}
