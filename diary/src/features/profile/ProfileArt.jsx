import { useTheme } from '../../context/theme';
import giftArt from '../../assets/bonuses/friend_invited.webp';
import reportsArt from '../../assets/bonuses/all_tests.webp';
import friendsArt from '../../assets/bonuses/compatibility.webp';
import settingsArt from '../../assets/bonuses/install_app.webp';
import bonusArt from '../../assets/bonuses/report_competence.webp';
import portraitArt from '../../assets/bonuses/portrait.webp';
import mirror from '../../assets/profile/portrait-symbols/self-esteem.webp';

const illustrations = {
  gift: { image: giftArt },
  bonuses: { image: bonusArt, cover: 'bonuses' },
  reports: { image: reportsArt, cover: 'portrait-woman' },
  portrait: { image: portraitArt, cover: 'portrait-woman' },
  portraitProgress: { image: mirror, cover: 'portrait-woman' },
  friends: { image: friendsArt, cover: 'friends' },
  settings: { image: settingsArt, cover: 'energy' },
};

export default function ProfileArt({ name, className }) {
  const { winter } = useTheme();
  const { image, cover } = typeof name === 'string' ? illustrations[name] : name;
  return winter && cover
    ? <span className={`${className} winter-figure`} data-cover={cover} aria-hidden="true" />
    : <img className={className} src={image} alt="" draggable="false" />;
}
