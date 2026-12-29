import { reportDate } from './reportHelpers';
import repeatingEventsImage from '../../assets/reports/repeating-events-handmade.webp';
import reactionsImage from '../../assets/reports/my-reactions-handmade.webp';
import energyImage from '../../assets/reports/energy-handmade.webp';
import competenceImage from '../../assets/reports/competence-handmade.webp';

export const REPORT_GROUPS = [
  {
    id: 'general',
    title: 'Поведенческий код',
    desc: 'Какие ситуации повторяются в твоей жизни? Посмотри, как ты на них реагируешь и что для тебя важно в эти моменты.',
    items: [
      {
        id: 'repeating_events',
        title: 'Какие события чаще всего повторяются в моей жизни?',
        shortTitle: 'Повторяющиеся события',
        bannerTitle: 'Повторяющиеся\nсобытия',
        subtitle: 'Что снова и снова происходит в моей жизни',
        question: 'Какие события чаще всего повторяются в моей жизни?',
        image: repeatingEventsImage,
        matches: (title) => title.includes('Повторяющиеся'),
      },
      {
        id: 'effective_reactions',
        title: 'На какие ситуации я реагирую эффективно, а на какие нет?',
        shortTitle: 'Мои реакции',
        bannerTitle: 'Мои\nреакции',
        subtitle: 'Как мои реакции влияют на происходящее',
        question: 'На какие ситуации я реагирую эффективно, а на какие нет?',
        image: reactionsImage,
        matches: (title) => title.includes('эффективно'),
      },
    ],
  },
  {
    id: 'career',
    title: 'Профориентация',
    desc: 'Какие занятия дают тебе силы? Узнай, когда ты чувствуешь себя на своём месте и на какие способности можешь опереться.',
    items: [
      {
        id: 'energy',
        title: 'Энергия',
        shortTitle: 'Энергия',
        subtitle: 'Что наполняет меня, а что забирает силы',
        question: 'Что дает мне энергию, а что ее забирает?',
        image: energyImage,
        matches: (title) => title.includes('Энергия'),
      },
      {
        id: 'competence',
        title: 'Чувство компетентности',
        shortTitle: 'Чувство компетентности',
        bannerTitle: 'Чувство\nкомпетентности',
        subtitle: 'На какой опыт и сильные стороны я могу опереться',
        question: 'На какой опыт и сильные стороны я могу опереться?',
        image: competenceImage,
        matches: (title) => title.includes('компетентност'),
      },
    ],
  },
  {
    id: 'personal',
    title: 'Что для меня важно',
    desc: 'Сравни свои решения в похожих ситуациях.',
    items: [{
      id: 'values',
      title: 'Мои ценности',
      shortTitle: 'Мои ценности',
      subtitle: 'Какие приоритеты повторяются и когда они меняются',
      question: 'Что для меня важнее всего?',
      matches: title => title === 'Мои ценности',
    }],
  },
];

export const REPORT_TYPES = REPORT_GROUPS.flatMap(g => g.items.map(item => ({ ...item, group: g.id })));

export const reportTypeOf = (report) =>
  REPORT_TYPES.find(t => report.title === t.title || t.matches(report.title));

export const PERIODS = [
  ['week', 'Неделя'],
  ['month', 'Месяц'],
  ['3months', '3 месяца'],
  ['year', 'Год'],
  ['all', 'Все время'],
  ['custom', 'Свой период'],
];

export { FEW_ENTRIES } from './reportHelpers';

export function formatDay(value) {
  const iso = reportDate(value);
  return new Date(iso?.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

// «12 сент. — 12 окт.» или «за все время»
export const periodLabel = (report) => (report.period_start
  ? `${formatDay(report.period_start)} — ${formatDay(report.period_end)}`
  : 'за все время');
