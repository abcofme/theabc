import ClayText from '../../components/ClayText';
import { ArrowRight, LoaderCircle } from '../../components/ClayIcon';
import { useProfile, portraitState } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import ProfileArt from '../profile/ProfileArt';
import './portrait-progress.css';

const titles = {
  tests: 'Портрет личности',
  ready: 'Создать портрет',
  outdated: 'Обновить портрет',
  done: 'Мой портрет',
};

export default function PortraitProgress() {
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const total = profile.total_tests;
  const passed = Math.min(profile.passed_tests, total);
  const title = isGeneratingPortrait ? 'Формируется…' : titles[portraitState(profile)];

  return (
    <button type="button" className="portrait-banner"
      onClick={() => navigate({ tab: 'profile', page: 'portrait' })}>
      <span className="portrait-banner__progress" aria-hidden="true">
        <ProfileArt name="portraitProgress" className="portrait-banner__art" />
        {total > 0 && (
          <span className="portrait-banner__score">
            <strong>{passed}</strong> / {total}
            <span className="portrait-banner__track clay-pressed">
              <span style={{ width: `${passed / total * 100}%` }} />
            </span>
          </span>
        )}
      </span>
      <span className="portrait-banner__link clay-raised-sm">
        <ClayText text={title} />
        <span className="portrait-banner__arrow ui-action-surface">
          {isGeneratingPortrait ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <ArrowRight size={16} />}
        </span>
      </span>
      {total > 0 && <span className="sr-only">Пройдено тестов {passed} из {total}</span>}
    </button>
  );
}
