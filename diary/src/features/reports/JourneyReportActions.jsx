import { ArrowRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import useJourney from '../path/useJourney';

export default function JourneyReportActions({ id, close }) {
  const { openPath } = useAppNav();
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
  </section>;
}
