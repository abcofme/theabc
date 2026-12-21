import ClayText from '../../components/ClayText';
import { ArrowRight } from '../../components/ClayIcon';
import { useAppNav } from '../../navigation/appNav';
import headerVine from '../../assets/profile/header-vine-handmade.webp';

// Примеры вопросов к отчётам меняются по дням и не зависят от текста записи.
const questions = [
  'Почему я соглашаюсь помочь, даже когда мечтаю об отдыхе?',
  'После каких разговоров у меня прибавляется сил, а после каких хочется тишины?',
  'Когда я говорю о том, что меня задело, а когда предпочитаю промолчать?',
  'Какими успехами я горжусь, а какие приписываю случайности?',
];

export default function AnalysisPath({ day, onNavigate }) {
  const { navigate } = useAppNav();
  const question = questions[(Number(day.slice(-2)) - 1) % questions.length];
  const openReports = () => {
    onNavigate?.();
    navigate({ tab: 'profile', section: 'reports' });
  };

  return (
    <section className="ui-card vine-card">
      <img className="vine-card__vine" src={headerVine} alt="" aria-hidden="true" width="512" height="512" draggable="false" />
      <div className="vine-card__content">
        <h2 className="text-xl leading-6 font-semibold pr-16">
          <ClayText text="Что мной движет?" />
        </h2>
        <p className="mt-3 pr-10 text-pretty">{question}</p>
        <p className="ui-secondary mt-2 text-pretty">
          Тесты показывают, как ты устроен. Дневник и отчёты помогают увидеть, какие ценности стоят за твоими повседневными решениями.
        </p>
        <button type="button" onClick={openReports} className="ui-button ui-button--outline mt-4">
          К отчётам в «Я» <ArrowRight size={18} />
        </button>
      </div>
    </section>
  );
}
