import { useState } from 'react';
import ClayText from '../../components/ClayText';
import { lazyScreen } from '../../components/lazyScreen';
import PortraitTile from '../profile/PortraitTile';
import ReportsSection from './ReportsSection';
import Pair from './compat/Pair';

const PortraitPage = lazyScreen(() => import('../profile/PortraitPage'));

export default function ReportsTab({ request, active }) {
  const [portrait, setPortrait] = useState(false);
  const [selected, select] = useState(null);
  const showPortrait = () => setPortrait(true);
  if (!active && portrait) setPortrait(false);

  return <div className="app-screen reports-tab" lang="ru">
    <ReportsSection request={request} active={active}>
      <Pair selected={selected} select={select} onPortrait={showPortrait} />
      <div className="reports-personal">
        <ClayText as="h2" className="report-group-title" text="Мои отчёты" />
        <PortraitTile onClick={showPortrait} />
      </div>
    </ReportsSection>
    {active && portrait && <PortraitPage onBack={() => setPortrait(false)} />}
  </div>;
}
