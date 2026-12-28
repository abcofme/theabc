import { useEffect, useState } from 'react';
import { currentUser } from '../../utils/platform';
import { useProfile } from '../../context/profile';
import { GuideContext } from './context';
import { demoPlan, demoStep } from './mode';
import { addGuideEntry, guideRoute, readGuide, removeGuideEntry, withTestResult } from './route';

export default function GuideProvider({ children }) {
  const { profile } = useProfile();
  const ownerId = currentUser()?.id;
  const key = demoStep || ownerId == null ? null : `abc-guide-v1:${ownerId}`;
  const [progress, setProgress] = useState(() => demoStep ? demoPlan(demoStep) : key ? readGuide(key) : { entries: [] });
  const [submitted, setSubmitted] = useState(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (key) {
      try { localStorage.setItem(key, JSON.stringify(progress)); } catch { /* Приватный режим. */ }
    }
  }, [key, progress]);

  const route = profile && guideRoute(withTestResult(profile, submitted?.profile === profile ? submitted.id : null), progress);
  const value = {
    route, collapsed, setCollapsed,
    testSaved(id) {
      setSubmitted({ id, profile });
      setProgress(prev => ({ ...prev, lastTestId: id }));
    },
    entryAdded: id => setProgress(prev => addGuideEntry(prev, route, id)),
    entryDeleted: id => setProgress(prev => removeGuideEntry(prev, id)),
    reportCreated(id) {
      if (route.kind === 'report') setProgress(prev => ({ ...prev, reportId: id }));
    },
    reportDeleted(id) {
      setProgress(prev => prev.reportId === id ? { ...prev, reportId: null } : prev);
    },
    restart: () => setProgress({ entries: [] }),
  };
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}
