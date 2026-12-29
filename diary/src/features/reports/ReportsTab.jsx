import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import ClayText from '../../components/ClayText';
import { lazyScreen } from '../../components/lazyScreen';
import PortraitTile from '../profile/PortraitTile';
import ReportsSection from './ReportsSection';
import Pair from './compat/Pair';
import { currentUser, isTestSite } from '../../utils/platform';

const PortraitPage = lazyScreen(() => import('../profile/PortraitPage'));
const SleepAndSteps = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./SleepAndSteps')) : null;

export default function ReportsTab({ request, active }) {
  const [portrait, setPortrait] = useState(false);
  // Pair размонтируется при смене вкладки. Храним обработанный переход выше,
  // чтобы при возвращении не открывать список друзей или выбор пары повторно.
  const handledPairRequest = useRef(null);
  const storageKey=(isTestSite ? 'azbuka-test:pair:' : 'azbuka:pair:')+currentUser()?.id;
  const [selected,setSelected]=useState(()=>{
    try {return JSON.parse(localStorage.getItem(storageKey));} catch {return null;}
  });
  const select=useCallback(value=>{
    setSelected(value);
    try {
      if(value) localStorage.setItem(storageKey,JSON.stringify(value));
      else localStorage.removeItem(storageKey);
    } catch { /* Выбор остаётся в этой вкладке. */ }
  },[storageKey]);
  const [example,setExample]=useState({});
  const saveExample=(deck,i,text)=>setExample(prev=>({...prev,[deck]:{...prev[deck],[i]:text}}));
  const showPortrait = () => setPortrait(true);
  if (!active && portrait) setPortrait(false);

  return <div className="app-screen reports-tab" lang="ru">
    <ReportsSection request={request} active={active}>
      <Pair active={active} selected={selected} select={select} onPortrait={showPortrait}
        request={request} handled={handledPairRequest} example={example} saveExample={saveExample} />
      <div className="reports-personal">
        <ClayText as="h2" className="report-group-title" text="Мои отчёты" />
        {SleepAndSteps && <Suspense fallback={null}>
          <SleepAndSteps key={request?.showSteps ? request.id : 'week'} showSteps={request?.showSteps} />
        </Suspense>}
        <PortraitTile onClick={showPortrait} />
      </div>
    </ReportsSection>
    {active && portrait && <PortraitPage onBack={() => setPortrait(false)} />}
  </div>;
}
