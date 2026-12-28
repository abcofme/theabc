import { useEffect, useState } from 'react';
import { currentUser } from '../../utils/platform';
import { useProfile } from '../../context/profile';
import { GuideContext } from './context';
import { isDemo } from './mode';
import { addGuideEntry, guideRoute, readGuide, removeGuideEntry, reviewGuideEntry, withTestResult } from './route';

export default function GuideProvider({ children }) {
  const { profile } = useProfile();
  const ownerId = currentUser()?.id;
  const key = isDemo || ownerId == null ? null : `abc-guide-v1:${ownerId}`;
  const [progress, setProgress] = useState(() => key ? readGuide(key) : { entries: [] });
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    if (key) {
      try { localStorage.setItem(key, JSON.stringify(progress)); } catch { /* Приватный режим. */ }
    }
  }, [key, progress]);

  const route = profile && guideRoute(withTestResult(profile, submitted?.profile === profile ? submitted.id : null), progress);
  const value = progress.finished ? null : {
    route,
    testSaved(id) {
      setSubmitted({ id, profile });
      setProgress(prev => ({ ...prev, lastTestId: id }));
    },
    entryAdded: (id, awaitingReply) => setProgress(prev => addGuideEntry(prev, route, id, awaitingReply)),
    reviewed: id => setProgress(prev => reviewGuideEntry(prev, id)),
    entryDeleted: id => setProgress(prev => removeGuideEntry(prev, id)),
    reportCreated(id) {
      if (route.kind === 'report') setProgress(prev => ({ ...prev, reportId: id }));
    },
    reportDeleted(id) {
      setProgress(prev => prev.reportId === id ? { ...prev, reportId: null } : prev);
    },
    finish() {
      if (route.kind === 'done') setProgress(prev => ({ ...prev, finished: true }));
    },
  };
  return <GuideContext.Provider value={value}>{children}</GuideContext.Provider>;
}
