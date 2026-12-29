import { ArrowRight, ChevronRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { previewOffer } from '../billing/previewOffer';
import useJourney from '../path/useJourney';
import star from '../../assets/ember/star.webp';

export default function JourneyReportActions({ id, close }) {
  const { openPath, openBilling } = useAppNav();
  const journey = useJourney();
  if (!id || id !== journey.quest?.reportId) return null;
  const resume = () => {
    close();
    openPath('journey');
  };
  return <section className="flex flex-col gap-4" aria-label="Мой путь">
    <button type="button" className="ui-button ui-button--primary" onClick={resume}>
      {journey.quest.stage === 'week' ? 'К итогам дня' : 'К моему шагу'} <ArrowRight size={20} />
    </button>
    <button type="button" className="ui-card flex items-center text-left gap-3" onClick={() => openBilling()}>
      <img src={star} width="46" height="46" alt="" className="shrink-0" />
      <span className="flex-1">
        <b>Premium · демо</b>
        <span className="ui-secondary block mt-1">{previewOffer(journey)}</span>
      </span>
      <ChevronRight size={18} />
    </button>
  </section>;
}
