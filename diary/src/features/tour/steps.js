// В туре нет пробных действий. Нажатие на подсвеченную кнопку сразу
// передаёт управление тому же экрану, что и при обычной работе.
export const steps = [
  { id:'topics', pose:'welcome', title:'Привет, я Дневник!',
    copy:'Выбери, что тебя волнует. Я помогу найти один шаг на сегодня.' },
  { id:'games', pose:'wink', title:'Трудно начать?',
    copy:'Распутай нити или собери блоки. Из твоих ответов я составлю черновик записи.' },
  { id:'tests', pose:'curious', title:'Как получить ответ?',
    copy:'Пройди один тест. Тогда я смогу отвечать на записи с учётом твоих результатов.' },
  { id:'map', pose:'turn', title:'Карта дня',
    copy:'Здесь соберутся записи за день. Отметь сердцем главный момент.' },
  { id:'reports', pose:'joy', title:'Что повторяется?',
    copy:'В отчётах увидишь, как ты реагируешь на события и какие шаги помогают.' },
];

export const diaryStep = { id:'diary', pose:'welcome', title:'Твой дневник',
  copy:'Здесь можно описать событие, записать свои чувства и вернуться к разговору.' };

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
