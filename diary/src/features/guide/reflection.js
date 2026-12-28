// В обучении опираемся на один конкретный ответ из каждого теста.
// Утверждение и вопрос зависят от выбора человека, оценку за него не выставляем.
const topics = {
  6: {
    id: 531, title: 'Восстановление сил',
    yes: ['После напряжённой работы тебе обычно хватает короткого отдыха.', 'Когда короткая пауза помогла тебе вернуться к делу?'],
    no: ['После напряжённой работы тебе не всегда хватает короткого отдыха.', 'Когда тебе не хватило короткой паузы? Что помогло потом?'],
  },
  12: {
    id: 231, title: 'Решения в команде',
    yes: ['Ты часто берёшь на себя решения в группе.', 'Вспомни, когда общее решение зависело от тебя. Чем всё закончилось?'],
    no: ['Ты нечасто берёшь на себя решения за всю группу.', 'Как ты участвуешь в общем решении, когда его принимает кто-то другой?'],
  },
  8: {
    id: 158, title: 'Отношение к ошибкам',
    yes: ['Ты требуешь от себя безошибочных решений.', 'Когда в последний раз хотелось сделать всё идеально? Что получилось?'],
    no: ['Ты допускаешь, что можешь ошибиться.', 'Вспомни, как что-то вышло неидеально. Какой была твоя реакция?'],
  },
  16: {
    id: 316, title: 'Свобода в работе',
    yes: ['В работе тебе важна свобода выбирать, как действовать.', 'Когда тебе удалось сделать задачу по-своему?'],
    no: ['Творческая свобода для тебя не всегда важнее чётких инструкций.', 'Когда тебе помог чёткий порядок действий?'],
  },
  5: {
    id: 87, title: 'Трудные задачи',
    yes: ['Ты предпочитаешь делить большую проблему на небольшие задачи.', 'Вспомни недавнюю трудность. Каким был первый маленький шаг?'],
    no: ['Делить задачу на части — не твой первый выбор.', 'Вспомни сложную задачу. Как удалось с ней справиться?'],
  },
};

export const reflections = ['Да, похоже', 'В этот раз иначе', 'Пока не знаю'];

export function focusQuestion(test) {
  return test.questions.find(q => q.id === topics[test.id]?.id);
}

export function describeAnswers(test, questions, answers) {
  const focus = focusQuestion(test) ?? questions[0];
  const yes = focus.answers[0].id === answers[questions.indexOf(focus)];
  const topic = topics[test.id];
  const [statement, prompt] = topic
    ? topic[yes ? 'yes' : 'no']
    : [`«${focus.name}» Твой ответ — «${yes ? 'Да' : 'Нет'}».`];
  const count = questions.filter((q, i) => answers[i] === q.answers[0].id).length;
  const summary = questions.length === 1 ? '' : `\n\nИз ${questions.length} вопросов «Да» — ${count}, «Нет» — ${questions.length - count}.`;
  return {
    title: topic?.title ?? test.name, prompt, statement,
    result: `## Твой ответ\n\n${topic ? `«${yes ? 'Да' : 'Нет'}». ` : ''}${statement}${summary}`,
  };
}

export function diaryReflection(results) {
  const latest = results.at(-1);
  // Между записями проходят два теста. Показываем оба ответа рядом с событием.
  const relevant = results.slice(-2);
  return {
    focus: latest.title,
    observations: relevant.map(r => r.statement),
    portrait_match_score: null,
    portrait_match_explanation: [
      '## Зеркало',
      ...relevant.map(r => r.statement),
      relevant.length === 1
        ? 'Теперь у нас есть и ответ на вопрос теста, и запись о твоём дне. Давай сравним их.'
        : 'Давай сопоставим эту запись с двумя последними ответами.',
    ].join('\n\n'),
  };
}

// Запись остаётся обычным текстом и не создаёт ссылок, картинок или разделов Markdown.
function excerpt(text) {
  const plain = text.trim().replace(/\s+/g, ' ');
  const clipped = plain.length > 240 ? plain.slice(0, 237) + '…' : plain;
  return clipped.replace(/[\\\x60*_[\]<>#!~|&]/g, '\\$&');
}

const reports = {
  effective_reactions: ['На какие ситуации я реагирую эффективно, а на какие нет?', 'Мои отметки в «Зеркале»', 'Какую из своих реакций хочется повторить? Что в этот раз помогло?'],
  repeating_events: ['Повторяющиеся события', 'События за выбранное время', 'Какая ситуация повторилась? Что изменилось в твоей реакции?'],
  energy: ['Энергия', 'Что давало и отнимало силы', 'Сравни записи. После какого события сил стало больше?'],
  competence: ['Чувство компетентности', 'Как я справляюсь с задачами', 'Какое из своих действий ты хочешь использовать ещё раз?'],
};

export function reflectionReport(type, entries) {
  const [title, heading, next] = reports[type];
  const parts = [`## ${heading}`];
  const counts = reflections.map(mark => entries.filter(e => e.reflection === mark).length);
  const summary = reflections.flatMap((mark, i) => counts[i] ? [`«${mark}» — ${counts[i]}`] : []);
  if (summary.length) parts.push(summary.join(' · '));
  entries.forEach((entry, i) => {
    parts.push(`## ${i + 1}. ${entry.focus ?? 'Запись'}`, `«${excerpt([entry.event, entry.addition].filter(Boolean).join(' '))}»`);
    if (entry.observations) parts.push(...entry.observations);
    if (entry.reflection) parts.push(`Твоя отметка — **«${entry.reflection}»**.`);
  });
  const compare = type === 'effective_reactions' && counts[0] && counts[1];
  parts.push('## Что попробовать', compare
    ? 'Сравни две записи с разными отметками. Что помогло тебе в этот раз поступить иначе? Хочешь повторить это в следующий раз?'
    : next);
  return { title, content: parts.join('\n\n') };
}
