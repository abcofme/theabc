import { useId } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import ProfileArt from './ProfileArt';
import './profile-tile.css';

export default function ProfileTile({ title, caption, art, onClick, completed, total }) {
  const captionId = useId();
  return (
    <button type="button" className="ui-card profile-tile" aria-label={title} aria-describedby={captionId} onClick={onClick}>
      <ProfileArt name={art} className="profile-tile__art" />
      <span className="flex-1 min-w-0">
        <ClayText className="profile-tile__title" text={title} />
        <span id={captionId} className="profile-tile__caption">{caption}</span>
        {total > 0 && completed != null && (
          <span className="profile-tile__progress" aria-hidden="true">
            <span style={{ width: `${Math.min(completed, total) / total * 100}%` }} />
          </span>
        )}
      </span>
      <ChevronRight className="profile-tile__arrow" size={16} />
    </button>
  );
}
