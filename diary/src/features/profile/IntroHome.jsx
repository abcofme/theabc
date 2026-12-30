import { ArrowRight, ChevronRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { useTheme } from '../../context/theme';
import { useProfile } from '../../context/profile';
import useJourney from '../path/useJourney';
import DiaryMascot from './DiaryMascot';
import ClayText from '../../components/ClayText';
import './diary-banner.css';
import flame from '../../assets/ember/still.webp';

const leads = {
  thought:'Вернуться к мысли', pause:'Выбрать маленький шаг', insight:'Посмотреть, что изменилось',
  quiz:'Продолжить в тестах', record:'Вернуться к записи', step:'Мой шаг на сегодня',
  return:'Как прошёл шаг?', week:'Мои итоги за день',
};

// Профиль показывает состояние того же диалога, что уже идёт в дневнике.
export default function IntroHome({ ProfileHeader, giftBanner, menu, active }) {
  const { openPath, navigate } = useAppNav();
  const { profile } = useProfile();
  const { today, winter, theme } = useTheme();
  const journey = useJourney();
  const { quest, task } = journey;
  const pending = profile.intro.pending_step && !quest?.stage;
  const resume = () => openPath('journey');
  const label = pending ? 'Отметить результат' : quest?.resting ? 'Сон и состояние'
    : leads[quest?.stage] ?? 'Разгрузить голову';
  const hint = pending ? 'В дневнике ждёт задание.' : quest?.stage === 'return' && task?.action ? task.action
    : quest?.stage === 'quiz' ? 'Я подберу тест по твоим ответам.'
      : quest?.stage === 'week' ? 'Давай сравним, что помогло в этот раз.' : null;

  return <div className="ui-stack">
    <ProfileHeader>
      <button className={winter ? 'diary-banner winter-header' : 'diary-banner'} type="button"
        onClick={pending ? () => navigate({tab:'diary', date:today, checkStep:true}) : resume}>
        <span className="diary-banner__art">
          <DiaryMascot initial="joy" active={active} decorative lively />
        </span>
        <span className="diary-banner__copy">
          {!winter && <ClayText className="diary-banner__title" text="Мой дневник" inverse={theme === 'light'} />}
          <span className="diary-banner__action">{label} <ArrowRight size={17} /></span>
        </span>
        {hint && <span className="diary-banner__hint">{hint}</span>}
      </button>
    </ProfileHeader>
    {giftBanner}
    <button className="ui-card flex items-center gap-3 text-left" type="button" onClick={() => openPath('levels')}>
      <img width="52" height="52" src={flame} alt="" />
      <span className="flex-1"><b>Мои 5 уровней</b><span className="ui-secondary block">От теста до отчёта</span></span>
      <ChevronRight size={18} />
    </button>
    {menu}
  </div>;
}
