import { useState } from 'react';
import { Question } from '../DialogTurns';
import { Start } from '../../quest/Scenes';
import { readJourney } from '../../path/journey';
import ModeButtons from './ModeButtons';

export default function ModeWelcome({ openMode, choose, welcome, resume }) {
  const [guided, setGuided] = useState(() => {
    const params = new URLSearchParams(location.search);
    const journey = readJourney();
    return !!(welcome || journey.diaryMode || journey.quest || params.get('demo') === 'journey' || params.get('tour') === '1');
  });
  if (guided) return <Start choose={choose} resume={resume} modes={<ModeButtons compact choose={openMode} />} />;
  return <div className="q-scene mode-welcome">
    <Question active prompt="Как тебе удобнее вести дневник?">
      <small>Режим можно менять в любой момент.</small>
    </Question>
    <ModeButtons choose={openMode} />
    <button className="q-link" type="button" onClick={() => setGuided(true)}>Помоги выбрать тему</button>
  </div>;
}
