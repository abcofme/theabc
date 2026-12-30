export const lineQuestions = 4;

const topics = [
  ['Работа', 'Сегодня думаю о работе.', 'work'],
  ['Разговор', 'Вспоминаю разговор.', 'chat'],
  ['Близкие', 'Думаю о близких.', 'friend'],
];
const feelings = [
  ['Тревогу', 'Мне тревожно.', 'worry'],
  ['Радость', 'Чувствую радость.', 'joy'],
  ['Покой', 'Мне спокойно.', 'calm'],
];
const quiet = ['Тишины', 'Сейчас хочется тишины.', 'quiet'];
const hugs = ['Объятий', 'Хочется объятий.', 'support'];
const rest = ['Отдыха', 'Хочется отдохнуть.', 'rest'];
const walk = ['Прогулки', 'Хочется прогуляться.', 'trip'];
const talk = ['Общения', 'Хочется с кем-нибудь поговорить.', 'chat'];

const tasks = ['Задачи', 'К рабочим задачам вернусь завтра.', 'work'];
const plans = ['Планы', 'Планы составлю завтра.', 'plans'];
const decision = ['Решение', 'Решение приму завтра.', 'thought'];
const reply = ['Ответ', 'Отвечу завтра.', 'send'];
const conversation = ['Разговор', 'К разговору вернусь завтра.', 'chat'];
const call = ['Звонок', 'Позвоню завтра.', 'friend'];
const chores = ['Дела', 'К делам вернусь завтра.', 'work'];

// В черновике хранится индекс готовой фразы. Новые добавляем в конец.
export const lineActions = [tasks, plans, decision, reply, conversation, call, chores]
  .map(([, text]) => text);

function wishes(feeling) {
  if (feeling === 'joy') return [talk, hugs, walk];
  if (feeling === 'calm') return [quiet, walk, rest];
  return [quiet, hugs, rest];
}

function tomorrow(topic) {
  if (topic === 'work') return [tasks, plans, decision];
  if (topic === 'chat') return [reply, decision, conversation];
  if (topic === 'friend') return [call, conversation, plans];
  return [chores, decision, conversation];
}

export function linePrompt(index, answers = []) {
  if (index === 0) return { title:'О чём сегодня думаешь?', choices:topics };
  if (index === 1) return { title:'Что при этом чувствуешь?', choices:feelings };
  if (index === 2) return {
    title:'Чего сейчас хочется?', choices:wishes(feelings[answers[1]?.choice]?.[2]),
  };
  return {
    title:'Что оставишь на завтра?', choices:tomorrow(topics[answers[0]?.choice]?.[2]),
  };
}

export function selectLineAnswer(answers, index, choice, own = '') {
  if (!Number.isInteger(index) || index < 0 || index >= lineQuestions || index > answers.length ||
    !Number.isInteger(choice)) return answers;
  const text = choice === -1 ? own.trim() : linePrompt(index, answers).choices[choice]?.[1];
  if (!text) return answers;

  const next = answers.slice();
  next[index] = { choice, text };
  // При правке меняется набор кнопок. Сохраняем фразу даже если её больше
  // нет в новом наборе. Собственные слова всегда остаются личным ответом.
  for (let i = index + 1; i < next.length; i++) {
    const saved = next[i];
    if (saved.choice === -1) continue;
    const updated = linePrompt(i, next).choices.findIndex(([, phrase]) => phrase === saved.text);
    if (updated !== saved.choice) next[i] = { choice:updated, text:saved.text };
  }
  return next;
}
