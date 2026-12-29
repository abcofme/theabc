import { formatResultText } from '../../components/resultFormatting.js';
import { matchTests, themes, totalQuestions } from '../diary/picker.js';

// В «Об усталости» есть тесты про стресс, восстановление и запас сил.
export function suggestedTopic(concern) {
  return [2, 2, 2, 0][concern];
}

const key = ownerId => 'azbuka-test:quest:quiz:v1:' + ownerId;

// У каждого профиля один активный маршрут. В хранилище только номера вариантов,
// без текста дневника, вопросов, результатов теста и ответов на сам тест.
export function readQuiz(ownerId, runId, concern) {
  if (ownerId != null && runId) {
    try {
      const row = JSON.parse(localStorage.getItem(key(ownerId)));
      if (row?.runId === runId && row.concern === concern && Number.isInteger(row.topic)
        && themes[row.topic] && Array.isArray(row.answers) && row.answers.length <= totalQuestions) {
        return { topic: row.topic, answers: row.answers, selectedId: row.selectedId };
      }
    } catch { /* Хранилище недоступно. */ }
  }
  return { topic: null, answers: [] };
}

export function saveQuiz(ownerId, runId, concern, state) {
  if (ownerId == null || !runId) return;
  try {
    localStorage.setItem(key(ownerId), JSON.stringify({ runId, concern, ...state }));
  } catch { /* Можно пройти маршрут в открытой вкладке. */ }
}

// Восстанавливаем именно объекты вопросов из банка: подбор исключает их по ссылке.
// В последнем вопросе порядок зависит от ответов и каталога, поэтому сохраняем ID цели.
export function selection(theme, answers, catalog) {
  const history = [];
  if (!theme) return { history };
  let match = matchTests(theme, history, catalog);
  for (const value of answers) {
    const { question } = match;
    if (!question || !Number.isInteger(value)) break;
    const index = question.final && value !== -1 ? question.options.findIndex(o => o.ids.includes(value)) : value;
    if (value !== -1 && !question.options[index]) break;
    history.push({ question, index });
    match = matchTests(theme, history, catalog);
  }
  return { history, ...match };
}

export function preview(text, name) {
  const lines = formatResultText(text, [name, 'Результат', 'Твой результат'], { testResult: true })
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`]/g, '').split('\n').map(s => s.trim()).filter(Boolean);
  const first = lines.find(line => !/^(?:#|\|)/.test(line)) || lines[0] || '';
  const plain = first.replace(/^[#•> -]+/, '');
  const sentence = plain.match(/^.+?[.!?…](?=\s|$)/)?.[0] || plain;
  return sentence.length > 155 ? sentence.slice(0, 152).replace(/\s+\S*$/, '') + '…' : sentence;
}
