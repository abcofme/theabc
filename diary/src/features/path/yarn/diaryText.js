// Формы для рассказа от первого лица. Подсказки о возможных чувствах
// и желаниях из банка вопросов не считаются ответами.
const places = {
  task: { work:'На работе', study:'На учёбе', home:'Дома', own:'В моём проекте', other:'В одном деле' },
  alone: { rest:'Во время отдыха', hobby:'За любимым делом', walk:'На прогулке',
    alone:'Наедине с собой', road:'В дороге', other:'В свободное время' },
};
const evidence = {
  said:'Мне об этом прямо сказали.', saw:'Сужу по другим поступкам.',
  guess:'Это моя догадка.', unknown:'Пока не знаю, на чём основана эта мысль.',
};
const feelings = {
  hurt:'Мне было обидно.', anger:'Помню свою злость.', sad:'Мне было грустно.',
  tired:'Помню чувство усталости.', shame:'Мне было неловко.', worry:'Мне было тревожно.',
  calm:'Мне было спокойно.', joy:'Мне было радостно.', proud:'Помню чувство гордости.',
  hope:'Мне было интересно.', regret:'Мне было жаль.', mixed:'Во мне всё смешалось.',
};
const senses = {
  tension:'Особенно запомнилось напряжение.', light:'Особенно запомнилась лёгкость.',
  heavy:'Особенно запомнилась тяжесть.', unknown:'Трудно выделить одно ощущение.',
};

const lower = text => text[0].toLowerCase() + text.slice(1);
const end = text => /[.!?…]»?$/u.test(text) ? text : text + '.';

function eventText({ topic, place, event }, row) {
  let where;
  if (topic === 'talk') where = place === 'other' ? 'В разговоре' : 'В разговоре ' + lower(row.place);
  else if (topic === 'chat') where = place === 'group' ? 'В чате друзей' : row.place;
  else if (topic === 'news') {
    const about = { me:'обо мне', people:'о близких', future:'о моих планах', money:'о деньгах', work:'о работе' };
    where = 'После новости' + (about[place] ? ' ' + about[place] : '');
  } else if (topic === 'other') where = place === 'other' ? '' : place === 'all' ? 'За день' : row.place;
  else where = places[topic]?.[place];
  if (event === 'other') return where
    ? 'Хочу записать, что произошло ' + lower(where) + '.'
    : 'Хочу записать один момент этого дня.';
  const explicit = topic === 'other' && {
    happy:'был приятный момент', wrong:'что-то не получилось',
    wait:'была неопределённость', over:'много всего случилось сразу',
  }[event];
  const what = explicit || lower(row.event);
  return end(where ? where + ' ' + what : what[0].toUpperCase() + what.slice(1));
}

function actionText({ wish, action }, text) {
  if (action === 'pause') return 'Пока могу ничего не делать.';
  if (text.startsWith('«')) return end((text.endsWith('?»') ? 'Могу спросить ' : 'Могу сказать ') + text);
  if (wish === 'pride') return 'Хочу отметить, ' + lower(text) + '.';
  if (wish === 'rest' && action === '0') return 'Могу провести десять минут без телефона.';
  return end('Могу ' + lower(text));
}

// До выбора события есть только заголовок и контекст. Начиная с события
// можно перенести и незаконченный разбор, не теряя уже выбранные ответы.
export function diaryText(moment, ownThought = '', ownEvent = '') {
  const answers = moment?.answers;
  if (!answers?.event || !Array.isArray(moment.rows)) return '';
  const row = Object.fromEntries(moment.rows.map(item => [item.key, item.label]));
  if (!row.event || !row.place) return '';
  const detail = answers.event === 'other' && typeof ownEvent === 'string' && ownEvent.trim();
  const story = [detail ? end(detail) : eventText(answers, row)];
  if (answers.thought === 'own') {
    const thought = typeof ownThought === 'string' ? ownThought.trim() : '';
    if (thought) story.push(end('Первая мысль — ' + (thought.startsWith('«') ? thought : '«' + thought.replace(/\.$/u, '') + '»')));
  } else if (answers.thought === 'none') story.push('Первую мысль не помню.');
  else if (row.thought) story.push(end('Первая мысль — ' + row.thought));
  if (evidence[answers.evidence]) story.push(evidence[answers.evidence]);

  const response = [feelings[answers.feel], senses[answers.sense]];
  if (answers.wish === 'unknown') response.push('Ещё не знаю, чего мне хотелось.');
  else if (row.wish) response.push('Хотелось' + (answers.wish === 'voice' ? ', ' : ' ') + lower(row.wish) + '.');
  if (row.action) response.push(actionText(answers, row.action));
  return [story.join(' '), response.filter(Boolean).join(' ')].filter(Boolean).join('\n\n');
}
