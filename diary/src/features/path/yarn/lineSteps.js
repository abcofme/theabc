// Короткие вопросы для игрового поля. Текст записи берётся из исходного
// маршрута, поэтому подписи на линии можно менять независимо от дневника.
const eventTitles = {
  talk: 'Как прошёл разговор?',
  chat: 'Что случилось в чате?',
  task: {
    work: 'Что произошло на работе?',
    study: 'Что произошло на учёбе?',
    home: 'Как шли домашние дела?',
    own: 'Как шли дела с проектом?',
    other: 'Как шли дела?',
  },
  news: 'Что принесла новость?',
  alone: {
    rest: 'Как прошёл отдых?',
    hobby: 'Как шло любимое дело?',
    walk: 'Как прошла прогулка?',
    alone: 'Как было наедине с собой?',
    road: 'Что запомнилось в дороге?',
    other: 'Что тогда произошло?',
  },
  other: {
    morning: 'Что запомнилось утром?',
    day: 'Что запомнилось днём?',
    evening: 'Что запомнилось вечером?',
    night: 'Что запомнилось ночью?',
    all: 'Что запомнилось за день?',
    other: 'Что осталось в памяти?',
  },
};

const actionTitles = {
  voice: 'Как донести свою мысль?',
  respect: 'Как обозначить границу?',
  clear: 'Как всё прояснить?',
  rest: 'Какая пауза подойдёт?',
  space: 'Как поступить по-своему?',
  help: 'Как облегчить нагрузку?',
  plan: 'С чего хочется начать?',
  bond: 'Как побыть вместе?',
  support: 'Что поможет тебе сейчас?',
  wait: 'Что делать, пока ждёшь?',
  thanks: 'Как поблагодарить?',
  repeat: 'Как вернуть этот момент?',
  share: 'Как поделиться моментом?',
  keep: 'Как запомнить этот момент?',
  pride: 'Что ценишь в своём успехе?',
  unknown: 'Что сейчас по силам?',
};

function lineTitle({ step, answers }) {
  const { topic, place, event, evidence, wish } = answers;
  switch (step.id) {
    case 'topic': return 'О чём хочется рассказать?';
    case 'place':
      if (topic === 'task') return 'О каком деле думаешь?';
      if (topic === 'alone') return 'Какой момент вспомнился?';
      if (topic === 'other') return 'Когда это случилось?';
      return step.question;
    case 'event': {
      const title = eventTitles[topic];
      return typeof title === 'string' ? title : title[place];
    }
    case 'thought':
      if (event === 'short') return 'Что подумалось об ответе?';
      if (event === 'silent' || (event === 'wait' && topic !== 'other')) return 'О чём думаешь, пока ждёшь?';
      if (event === 'conflict') return 'Что подумалось после спора?';
      return 'Какая мысль была первой?';
    case 'evidence': return 'На чём основана эта мысль?';
    case 'feel': return evidence === 'guess' ? 'Что вызвала эта догадка?' : 'Какое чувство возникло?';
    case 'sense': return 'Что ощущалось в теле?';
    case 'wish':
      if (event === 'conflict') return 'Чего хотелось в споре?';
      if (topic === 'talk') return 'Чего хотелось в разговоре?';
      if (topic === 'chat') return 'Чего хотелось в переписке?';
      return 'Чего тогда хотелось?';
    case 'action':
      if (event === 'silent' && wish === 'clear') return 'Как быть с сообщением?';
      return actionTitles[wish];
  }
}

function linePages(choices) {
  const order = choices.map((_, i) => i);
  const own = choices.findIndex(choice => choice.own);
  if (own >= 0) {
    order.splice(own, 1);
    order.splice(1, 0, own);
  }

  const short = i => {
    const { label } = choices[i];
    return label.length <= 16 && label.split(' ').every(word => word.length <= 11);
  };
  // Собираем с конца. Тройка подходит, только если и оставшиеся ответы
  // помещаются на линиях без обрезки и последней страницы с одной кнопкой.
  const pages = [];
  pages[order.length] = [];
  for (let i = order.length - 2; i >= 0; i--) {
    if (pages[i + 3] && order.slice(i, i + 3).every(short)) {
      pages[i] = [order.slice(i, i + 3), ...pages[i + 3]];
    } else if (pages[i + 2]) {
      pages[i] = [order.slice(i, i + 2), ...pages[i + 2]];
    }
  }
  return pages[0];
}

export function lineStep(moment) {
  const step = moment?.step;
  if (!step || step.meter) return null;
  const choices = [...step.choices, ...step.more].map(({ id, label }) => {
    const own = (step.id === 'event' && id === 'other') || (step.id === 'thought' && id === 'own');
    return { id, label: own ? 'Своё' : label, own };
  });
  return { title: lineTitle(moment), choices, pages: linePages(choices) };
}
