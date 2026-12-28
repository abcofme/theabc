import ProgressBanner from '../../components/ProgressBanner';
import { useProfile, portraitState } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import ProfileArt from '../profile/ProfileArt';

const titles = {
  tests: 'Портрет личности',
  ready: 'Создать портрет',
  outdated: 'Обновить портрет',
  done: 'Мой портрет',
};

export default function PortraitProgress({ disabled }) {
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const total = profile.total_tests;
  const passed = Math.min(profile.passed_tests, total);
  const title = isGeneratingPortrait ? 'Формируется…' : titles[portraitState(profile)];

  return (
    <ProgressBanner title={title} label="Пройдено тестов" passed={passed} total={total}
      disabled={disabled} loading={isGeneratingPortrait} onClick={() => navigate({ tab: 'profile', page: 'portrait' })}>
      <ProfileArt name="portraitProgress" className="progress-banner__art" />
    </ProgressBanner>
  );
}
