import { useState } from 'react';
import { Question } from '../DialogTurns';
import { Start } from '../../quest/Scenes';
import { readJourney, setJourney } from '../../path/journey';
import ModeButtons from './ModeButtons';

export default function ModeWelcome({ pause, choose }) {
  const [guided, setGuided] = useState(() => {
    const params = new URLSearchParams(location.search);
    const journey = readJourney();
    return !!(journey.diaryMode || journey.quest || params.get('demo') === 'journey' || params.get('tour') === '1');
  });
  if (guided) return <Start choose={choose} pause={pause} />;
  return <div className="q-scene mode-welcome">
    <Question active prompt="Как тебе удобнее вести дневник?">
      <small>Режим можно менять в любой момент.</small>
    </Question>
    <ModeButtons choose={diaryMode => {
      setJourney({ diaryMode });
      pause();
    }} />
    <button className="q-link" type="button" onClick={() => setGuided(true)}>Помоги выбрать тему</button>
  </div>;
}
