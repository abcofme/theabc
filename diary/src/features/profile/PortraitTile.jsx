import { useProfile, portraitState } from '../../context/profile';
import ProfileTile from './ProfileTile';

const captions = {
  tests: (p) => `${p.passed_tests} из ${p.total_tests} тестов`,
  ready: () => 'Можно создать',
  outdated: () => 'Можно обновить',
  done: () => 'Читать разбор',
};

export default function PortraitTile({ onClick }) {
  const { profile, isGeneratingPortrait } = useProfile();
  return <ProfileTile title="Портрет личности" art="portrait" onClick={onClick}
    caption={isGeneratingPortrait ? 'Формируется…' : captions[portraitState(profile)](profile)}
    completed={profile.passed_tests} total={profile.total_tests} />;
}
