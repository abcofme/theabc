import { useEffect, useState } from 'react';
import { ArrowRight, ChevronRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import { useTheme } from '../../context/theme';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { readDemoAccess, trialDays } from '../billing/previewPlans';
import { previewOffer } from '../billing/previewOffer';
import useJourney from '../path/useJourney';
import ProfileHome from './ProfileHome';
import DiaryMascot from './DiaryMascot';
import '../diary/dialogue.css';
import flame from '../../assets/ember/still.webp';

const leads = {
  thought:'Вернуться к мысли', pause:'Выбрать маленький шаг', insight:'Посмотреть, что изменилось',
  quiz:'Продолжить в тестах', record:'Вернуться к записи', step:'Мой шаг на сегодня',
  return:'Как прошёл шаг?', week:'Мои итоги за день',
};

// Профиль показывает состояние того же диалога, что уже идёт в дневнике.
export default function IntroHome({ ProfileHeader, menu, active }) {
  const { openPath, openBilling, navigate } = useAppNav();
  const { profile } = useProfile();
  const { today } = useTheme();
  const owner = currentUser()?.id;
  const journey = useJourney();
  const { quest, task } = journey;
  const [access, updateAccess] = useState(() => readDemoAccess(owner));
  useEffect(() => {
    const update = () => updateAccess(readDemoAccess(owner));
    window.addEventListener('preview-access', update);
    window.addEventListener('focus', update);
    return () => {
      window.removeEventListener('preview-access', update);
      window.removeEventListener('focus', update);
    };
  }, [owner]);
  const pending = profile.intro.pending_step && !quest?.stage;
  const resume = () => openPath('journey');
  const label = pending ? 'Отметить результат' : quest?.resting ? 'Сон и состояние'
    : leads[quest?.stage] ?? 'Разгрузить голову';
  const actions = <>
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
    <button className="intro-benefit" type="button" onClick={() => openBilling()}>
      {previewOffer(journey)}
      <b>{access ? access.title + ' · демо' : 'Premium · проба на ' + trialDays + ' день'} ›</b>
    </button>
  </>;
  return <ProfileHome ProfileHeader={ProfileHeader} menu={actions} onStart={resume} />;
}
