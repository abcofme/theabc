import temperament from '../../assets/tests/temperament-handmade.webp';
import sociability from '../../assets/tests/sociability-handmade.webp';
import selfEsteem from '../../assets/tests/self-esteem-handmade.webp';
import personality from '../../assets/tests/personality-handmade.webp';
import career from '../../assets/tests/career-handmade.webp';
import frameInsets from '../../assets/tests/frames/frame-insets.json';

const edgeImages = import.meta.glob('../../assets/tests/frames/*.webp', { eager: true, query: '?url', import: 'default' });
const frameFor = (theme) => {
  const top = edgeImages[`../../assets/tests/frames/${theme}-top.webp`];
  const bottom = edgeImages[`../../assets/tests/frames/${theme}-bottom.webp`];
  return top && bottom ? { top, bottom, ...frameInsets[theme] } : undefined;
};

export const categoryBanners = {
  'Темперамент': {
    image: temperament, theme: 'temperament', frame: frameFor('temperament'),
    question: 'Быстро устаёшь и отвлекаешься?',
    description: 'Найди темп, в котором тебе легче сосредоточиться и беречь силы.',
  },
  'Личность': {
    image: personality, theme: 'personality', frame: frameFor('personality'),
    question: 'Хочется покоя, а мысли не отпускают?',
    description: 'Разберись, как ты реагируешь на стресс и что помогает тебе успокоиться.',
  },
  'Самооценка': {
    image: selfEsteem, theme: 'self-esteem', frame: frameFor('self-esteem'),
    question: 'Кажется, что до идеала далеко?',
    description: 'Посмотри, где ты требуешь от себя слишком многого и какие успехи не замечаешь.',
  },
  'Общительность': {
    image: sociability, theme: 'sociability', frame: frameFor('sociability'),
    question: 'Одиноко даже вдвоём?',
    description: 'Узнай, как ты ведёшь себя в споре и что мешает вам с близким человеком услышать друг друга.',
  },
  'Профориентация': {
    image: career, theme: 'career', frame: frameFor('career'),
    question: 'Цели не зажигают?',
    description: 'Выясни, какие задачи тебя увлекают и чего ты на самом деле хочешь от работы.',
  },
};
