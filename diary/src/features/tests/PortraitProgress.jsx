import ClayText from '../../components/ClayText';
import { ArrowRight } from '../../components/ClayIcon';
import { useProfile, portraitState } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import './portrait-progress.css';

export default function PortraitProgress() {
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const total = profile.total_tests;
  const passed = Math.min(profile.passed_tests, total);
  const state = portraitState(profile);
  const action = isGeneratingPortrait ? 'Формируется…' : {
    tests: 'К портрету',
    ready: 'Можно создать',
    outdated: 'Можно обновить',
    done: 'Читать портрет',
  }[state];

  return (
    <section className="portrait-banner clay-raised" aria-label="Портрет личности">
      <ClayText as="h2" text="Портрет личности" />
      {total > 0 && <>
        <p><span>Пройдено <span className="portrait-banner__unit">тестов</span></span> <strong>{passed} из {total}</strong></p>
        <div className="portrait-banner__track clay-pressed" role="progressbar" aria-label="Пройденные тесты"
          aria-valuenow={passed} aria-valuemax={total} aria-valuemin={0}>
          <div style={{ width: `${passed / total * 100}%` }} />
        </div>
      </>}
      <button type="button" className="portrait-banner__button ui-action-surface clay-raised-sm"
        onClick={() => navigate({ tab: 'profile', page: 'portrait' })}>
        {action} <ArrowRight size={16} />
      </button>
    </section>
  );
}
