import { ArrowRight, ChevronRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { useTheme } from '../../context/theme';
import { useProfile } from '../../context/profile';
import useJourney from '../path/useJourney';
import DiaryMascot from './DiaryMascot';
import '../diary/dialogue.css';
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
  const { today } = useTheme();
  const journey = useJourney();
  const { quest, task } = journey;
  const pending = profile.intro.pending_step && !quest?.stage;
  const resume = () => openPath('journey');
  const label = pending ? 'Отметить результат' : quest?.resting ? 'Сон и состояние'
    : leads[quest?.stage] ?? 'Разгрузить голову';
  return <div className="ui-stack">
    <ProfileHeader />
    {giftBanner}
    <div className="ui-card dialog-box ui-stack">
      <div className="dialog-question">
        <div className="dialog-mascot"><DiaryMascot initial="welcome" active={active} /></div>
        <div className="dialog-bubble">
          {pending ? 'В дневнике ждёт задание.' : quest?.stage === 'return' && task?.action ? task.action
            : quest?.stage === 'quiz' ? 'Я подберу тест по твоим ответам.'
              : quest?.stage === 'week' ? 'Давай сравним, что помогло в этот раз.'
                : 'Одна мысль, пара минут и один шаг на сегодня.'}
        </div>
      </div>
      <button className="ui-button ui-button--primary" type="button" onClick={pending
        ? () => navigate({tab:'diary', date:today, checkStep:true}) : resume}>
        {label} <ArrowRight size={18} />
      </button>
    </div>
    <button className="ui-card flex items-center gap-3 text-left" type="button" onClick={() => openPath('levels')}>
      <img width="52" height="52" src={flame} alt="" />
      <span className="flex-1"><b>Мои 5 уровней</b><span className="ui-secondary block">От теста до отчёта</span></span>
      <ChevronRight size={18} />
    </button>
    {menu}
  </div>;
}
