import { formatResultText } from '../../components/resultFormatting.js';
import { matchTests, themes, totalQuestions } from '../diary/picker.js';

// В «Об усталости» есть тесты про стресс, восстановление и запас сил.
export function suggestedTopic(concern) {
  return [2, 2, 2, 0][concern];
}

const key = ownerId => (import.meta.env?.BASE_URL === '/test/' ? 'azbuka-test' : 'azbuka') + ':quest:quiz:v1:' + ownerId;

// У каждого профиля один активный маршрут. В хранилище только номера вариантов,
// без текста дневника, вопросов, результатов теста и ответов на сам тест.
export function readQuiz(ownerId, runId, concern, hint = 0) {
  if (ownerId != null && runId) {
    try {
      const row = JSON.parse(localStorage.getItem(key(ownerId)));
      if (row?.runId === runId && row.concern === concern && (row.hint ?? 0) === hint && Array.isArray(row.answers)
        && row.answers.length <= totalQuestions && (row.topic === null || (Number.isInteger(row.topic) && themes[row.topic]))) {
        const state = { topic: row.topic, answers: row.answers, selectedId: row.selectedId };
        if (Number.isInteger(row.catalogId)) state.catalogId = row.catalogId;
        return state;
      }
    } catch { /* Хранилище недоступно. */ }
  }
  return { topic: null, answers: [] };
}

// Результат из каталога можно открыть на любом шаге и потом продолжить подбор.
// Текст и вопросы берём из текущего профиля, а сразу после отправки — из ответа API.
export function quizResult(catalog, id, incoming) {
  const saved = catalog.find(test => test.id === id && test.passed);
  const recent = incoming?.id === id && incoming?.passed ? incoming : null;
  if (recent?.discussion?.progress_id > (saved?.discussion?.progress_id ?? 0)) return recent;
  return saved ?? recent;
}

export function saveQuiz(ownerId, runId, concern, state, hint = 0) {
  if (ownerId == null || !runId) return;
  try {
    localStorage.setItem(key(ownerId), JSON.stringify({ runId, concern, hint, ...state }));
  } catch { /* Можно пройти маршрут в открытой вкладке. */ }
}

// Результат из каталога закрываем без потери ответов. Из любой рекомендации
// возвращаемся к пятому вопросу, даже если тест выбран вручную из списка.
export function previousQuizStep(state, history, direct) {
  if (direct) return { ...state, catalogId: null };
  if (!history.length) return null;
  return { topic: state.topic, answers: state.answers.slice(0, history.length - 1) };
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
