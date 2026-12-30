// Первый запуск идёт за настоящими действиями. Отдельного счётчика кликов нет.
export const milestones = [
  { stage:'start', title:'Тема', greeting:'Привет, я Дневник!',
    copy:'Выбери тему. Вместе найдём шаг на сегодня.' },
  { stage:'thought', title:'Мысль', copy:'Достаточно пары слов. Можно голосом.' },
  { stage:'pause', title:'Шаг', copy:'Выбери один небольшой шаг.' },
];
const finish = { stage:'insight',
  copy:'Для записи нажми «Сразу в дневник». Для моего ответа пройди тест.' };
const lessons = [...milestones, finish].map((item, index) => ({ ...item, index }));
export const lesson = stage => lessons.find(item => item.stage === stage);

// Обзор разделов при повторном запуске из уже заполненного дневника.
export const steps = [
  { id:'diary', pose:'welcome', title:'Твой дневник',
    copy:'Здесь можно описать событие, записать свои чувства и вернуться к разговору.' },
  { id:'games', pose:'wink', title:'Трудно начать?',
    copy:'Распутай нити или собери блоки. Из твоих ответов я составлю черновик записи.' },
  { id:'tests', pose:'curious', title:'Зачем проходить тесты?',
    copy:'Для разговора тесты не нужны. После первого теста можно запросить подробный разбор записи.' },
  { id:'map', pose:'turn', title:'Карта дня',
    copy:'Здесь соберутся записи за день. Отметь сердцем главный момент.' },
  { id:'reports', pose:'joy', title:'Что повторяется?',
    copy:'В отчётах увидишь, как ты реагируешь на события и какие шаги помогают.' },
];

export function newReader(profile, journey) {
  const intro = profile.intro;
  return !journey.tourSeen && !journey.guideHidden && !journey.quest &&
    intro?.has_entry === false && !intro.has_report && !intro.first_answer_at &&
    !profile.categories.some(group => group.tests.some(test => test.passed));
}

// Подсказка остаётся возле цели, но не закрывает её, даже если цель
// закреплена у края экрана. На маленьких экранах текст можно прокрутить.
export function placement(spot, frame, width, height) {
  const gap = 18;
  const before = spot.top - frame.top - gap;
  const after = frame.bottom - spot.bottom - gap;
  const above = before >= height || before >= after;
  const free = Math.max(0, above ? before : after);
  const middle = (spot.left + spot.right) / 2;
  const left = Math.max(frame.left, Math.min(middle - width / 2, frame.right - width));
  const top = above ? spot.top - gap - Math.min(height, free) : spot.bottom + gap;
  return { above, left, top, free, arrow:Math.max(26, Math.min(middle - left, width - 26)) };
}
