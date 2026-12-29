import { useId } from 'react';
import { Play } from 'lucide-react';
import { useAppNav } from '../../navigation/appNav';
import IntroStory from './IntroStory';
import storyCover from '../../assets/intro/anya-story.webp';
import './intro-home.css';

// В основной версии сразу открываем профиль, независимо от количества записей.
export default function ProfileHome({ ProfileHeader, menu, onStart }) {
  const { navigate } = useAppNav();
  const storyId = useId();
  function showStory() {
    const story = document.getElementById(storyId);
    story?.scrollIntoView({ block: 'start' });
    story?.focus({ preventScroll: true });
  }
  return <div className="intro-home">
    <ProfileHeader>
      <button type="button" className="intro-story-banner" aria-controls={storyId} onClick={showStory}>
        <img src={storyCover} width="540" height="433" alt="" draggable="false" />
        <span><Play size={15} fill="currentColor" aria-hidden="true" />История Ани</span>
      </button>
    </ProfileHeader>
    {menu}
    <IntroStory id={storyId} onStart={onStart ?? (() => navigate({ tab: 'diary' }))} />
  </div>;
}
