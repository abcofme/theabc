// Вопрос выбирают явно. Уже начатый ответ или исправленный текст не заменяем.
export function initialWords(draft, question) {
  return draft || question || '';
}

export function includesQuestion(text, question) {
  return !!question && (text ?? '').trimStart().startsWith(question);
}

// Подсказка обычной записи остаётся в интерфейсе. Вопрос, подставленный
// в поле из теста или карты, второй раз над полем не показываем.
export function entryHeading(text, supplied) {
  if (!supplied) return 'О чём хочешь написать?';
  return includesQuestion(text, supplied) ? null : supplied;
}

export function insertQuestion(text, question) {
  if (!question || includesQuestion(text, question)) return text;
  return text.trim() ? question + '\n\n' + text : question;
}

// При возврате к выбору из теста сохраняем всё, что человек добавил к вопросу.
export function withoutQuestion(text, question) {
  if (!question || !text.startsWith(question)) return text;
  return text.slice(question.length).replace(/^\n\n/, '');
}
