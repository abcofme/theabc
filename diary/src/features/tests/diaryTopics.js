// Вопросы приглашают вспомнить конкретный случай и не предполагают, каким вышел результат теста.
const topics = {
  // Темперамент
  6: {
    topic: 'о запасе сил',
    question: 'Что сегодня отняло больше всего сил? Как ты это ощущаешь?',
    sheet: 'energy', position: 'left top',
  },
  27: {
    topic: 'о твоём темпе',
    question: 'В какой момент сегодня тебе хотелось ускориться или замедлиться?',
    sheet: 'energy', position: 'right top',
  },

  // Личность
  5: {
    topic: 'о стрессе',
    question: 'Когда всё пошло не по плану, что помогло тебе прийти в себя?',
    sheet: 'energy', position: 'left bottom',
  },
  14: {
    topic: 'о настроении',
    question: 'Какая мелочь недавно изменила твоё настроение на весь день?',
    sheet: 'energy', position: 'right bottom',
  },
  15: {
    topic: 'о характере',
    question: 'Какой твой поступок недавно удивил даже тебя?',
    sheet: 'self', position: 'left top',
  },

  // Самооценка
  3: {
    topic: 'о первом впечатлении',
    question: 'Вспомни недавнее знакомство. Как думаешь, что в тебе заметили сразу?',
    sheet: 'self', position: 'right top',
  },
  8: {
    topic: 'о самооценке',
    question: 'За что сегодня хочется себя похвалить, даже если вышло не идеально?',
    sheet: 'self', position: 'left bottom',
  },
  9: {
    topic: 'о твоей жизни',
    question: 'Какой момент этой недели хотелось бы повторять почаще?',
    sheet: 'self', position: 'right bottom',
  },

  // Общительность
  2: {
    topic: 'о знакомствах',
    question: 'С кем из новых знакомых было легко заговорить? Что помогло?',
    sheet: 'conversation', position: 'left top',
  },
  10: {
    topic: 'о дружбе',
    question: 'Что недавно сделал для тебя друг? Чем тебе это запомнилось?',
    sheet: 'conversation', position: 'right top',
  },
  11: {
    topic: 'об умении слушать',
    question: 'Вспомни разговор, когда очень хотелось дать совет. Что было дальше?',
    sheet: 'conversation', position: 'left bottom',
  },
  12: {
    topic: 'о роли в команде',
    question: 'В каком общем деле тебе захотелось взять инициативу на себя?',
    sheet: 'choices', position: 'left top',
  },
  13: {
    topic: 'об отношениях',
    question: 'Вспомни недавний спор. Что тебе особенно хотелось объяснить?',
    sheet: 'conversation', position: 'right bottom',
  },

  // Профориентация
  4: {
    topic: 'о выборе профессии',
    question: 'Чью работу тебе хотелось бы попробовать на один день? Почему?',
    sheet: 'career', position: 'left top',
  },
  16: {
    topic: 'о любимых задачах',
    question: 'За каким занятием время в последний раз пролетело незаметно?',
    sheet: 'career', position: 'right top',
  },
  17: {
    topic: 'о карьере',
    question: 'Чем в своей жизни ты не хочешь жертвовать даже ради работы мечты?',
    sheet: 'career', position: 'left bottom',
  },
  18: {
    topic: 'о мотивации',
    question: 'За какую работу ты берёшься с охотой? Что в ней привлекает?',
    sheet: 'career', position: 'right bottom',
  },
  19: {
    topic: 'о трудном выборе',
    question: 'Когда в последний раз разум подсказывал одно, а чувства — другое?',
    sheet: 'choices', position: 'right top',
  },
  20: {
    topic: 'об эмпатии',
    question: 'Чьё настроение недавно передалось тебе? Как это на тебя повлияло?',
    sheet: 'choices', position: 'left bottom',
  },
  21: {
    topic: 'о помощи другим',
    question: 'Вспомни последнюю просьбу о помощи. Тебе хотелось сказать «да»?',
    sheet: 'choices', position: 'right bottom',
  },
};

const defaultTopic = {
  topic: 'о твоём результате',
  question: 'Что в результате теста тебе знакомо по собственному опыту?',
};

export function diaryTopic(testId) {
  return topics[testId] ?? defaultTopic;
}
