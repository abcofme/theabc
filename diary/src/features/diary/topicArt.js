import mirror from '../../assets/profile/portrait-symbols/self-esteem.webp';
import speech from '../../assets/profile/portrait-symbols/sociability.webp';
import flame from '../../assets/profile/portrait-symbols/temperament.webp';
import compass from '../../assets/profile/portrait-symbols/career.webp';
import self from '../../assets/intro/topic-self.webp?inline';
import relationships from '../../assets/intro/topic-relationships.webp?inline';
import rest from '../../assets/intro/topic-rest.webp?inline';
import work from '../../assets/intro/topic-work.webp?inline';

// В знакомстве и подборе теста на стенде показываем одни и те же четыре символа круглый год.
const intro = import.meta.env.BASE_URL === '/test/';
export const illustrations = [
  { ...(intro ? { image: self } : { image: mirror, cover: 'self-esteem' }), caption: 'Самооценка, волнение и выбор' },
  { ...(intro ? { image: relationships } : { image: speech, cover: 'sociability' }), caption: 'Общение, споры и поддержка' },
  { ...(intro ? { image: rest } : { image: flame, cover: 'temperament' }), caption: 'Запас сил, темп и настроение' },
  { ...(intro ? { image: work } : { image: compass, cover: 'career' }), caption: 'Интерес к делу и роль в команде' },
];
