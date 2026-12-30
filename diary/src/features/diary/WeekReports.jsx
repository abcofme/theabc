import WeekGoal from './WeekGoal';
import events from '../../assets/bonuses/report_repeating_events.webp';
import reactions from '../../assets/bonuses/report_effective_reactions.webp';
import energy from '../../assets/bonuses/report_energy.webp';
import competence from '../../assets/bonuses/report_competence.webp';
import values from '../../assets/reports/my-values.webp';

const guides = {
  repeating_events: {
    icon: events,
    question: 'Что сегодня случилось уже не в первый раз? Вспомни ещё один похожий момент.',
  },
  effective_reactions: {
    icon: reactions,
    question: 'Какой была твоя первая реакция? Что произошло потом?',
  },
  energy: {
    icon: energy,
    question: 'Сколько сил у тебя было до этого дела и сколько осталось после?',
  },
  competence: {
    icon: competence,
    question: 'С какой задачей сегодня получилось справиться? Что именно тебе помогло?',
  },
  values: {
    icon: values,
    question: 'Вспомни недавний выбор. Что для тебя в этот момент было важнее всего, какие были приоритеты?',
  },
};

export function WeekReports({ data, today, onGo }) {
  return <WeekGoal week={data.week} today={today} onGo={onGo} guides={guides} />;
}
