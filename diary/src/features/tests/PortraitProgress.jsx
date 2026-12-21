import ClayText from '../../components/ClayText';
import { ArrowRight, LoaderCircle, Sparkles } from '../../components/ClayIcon';
import { useProfile, portraitState } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import portrait from '../../assets/progress/portrait.webp';
import './portrait-progress.css';

const titles = {
  tests: 'Портрет личности',
  ready: 'Создать портрет',
  outdated: 'Обновить портрет',
  done: 'Мой портрет',
};

// Нижнюю правую часть рамки занимают счётчик и кнопка.
const arc = 80;

export default function PortraitProgress() {
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const total = profile.total_tests;
  const passed = Math.min(profile.passed_tests, total);
  const title = isGeneratingPortrait ? 'Формируется…' : titles[portraitState(profile)];

  return (
    <button type="button" className="portrait-banner"
      onClick={() => navigate({ tab: 'profile', page: 'portrait' })}>
      <span className="portrait-banner__sky" aria-hidden="true">
        {total > 0 && (
          <svg className="portrait-banner__ring" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="57" pathLength="100" strokeDasharray={`${arc} 100`} />
            {passed > 0 && <circle cx="60" cy="60" r="57" pathLength="100" strokeDasharray={`${arc * passed / total} 100`} />}
          </svg>
        )}
        <Sparkles className="portrait-banner__stars" size={30} />
        <img className="portrait-banner__art" src={portrait} width="116" height="116" alt="" draggable="false" />
        <Sparkles className="portrait-banner__stars portrait-banner__stars--right" size={22} />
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
