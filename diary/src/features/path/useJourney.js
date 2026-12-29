import { useState, useEffect } from 'react';
import { readJourney } from './journey';

export default function useJourney() {
  const [data, setData] = useState(readJourney);
  useEffect(() => {
    const update = () => setData(readJourney());
    window.addEventListener('journey-updated', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('journey-updated', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return data;
}
