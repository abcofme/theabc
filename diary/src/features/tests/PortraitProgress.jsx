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

// Счётчик и кнопка занимают нижнюю правую четверть. На последнем тесте круг замыкается.
const arc = 75;

export default function PortraitProgress({ disabled }) {
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const total = profile.total_tests;
  const passed = Math.min(profile.passed_tests, total);
  const title = isGeneratingPortrait ? 'Формируется…' : titles[portraitState(profile)];

  return (
    <button type="button" disabled={disabled} className="portrait-banner"
      onClick={() => navigate({ tab: 'profile', page: 'portrait' })}>
      <span className="portrait-banner__progress" aria-hidden="true">
        <svg className="portrait-banner__ring" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="57" />
          {passed > 0 && (
            <circle cx="60" cy="60" r="57" pathLength="100"
              strokeDasharray={passed < total ? `${arc * passed / total} 100` : undefined} />
          )}
        </svg>
        <ProfileArt name="portraitProgress" className="portrait-banner__art" />
        {total > 0 && (
          <span className="portrait-banner__score">
            <strong>{passed}</strong> / {total}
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
