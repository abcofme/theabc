import { useEffect, useState } from 'react';
import { dayKey } from './utils';

export default function useLocalDay() {
  const [today, setToday] = useState(() => dayKey(new Date()));

  useEffect(() => {
    let timer;
    function sync() {
      clearTimeout(timer);
      const now = new Date();
      setToday(dayKey(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(sync, midnight - now);
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  return today;
}
