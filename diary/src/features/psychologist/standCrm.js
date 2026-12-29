export const stages = ['Новая', 'В работе', 'Завершена'];
export const nextSteps = ['Уточнить запрос', 'Согласовать время', 'Предложить упражнение', 'Собрать обратную связь'];
export const noteLimit = 280;

export const newLead = () => ({ name: '', topic: '', stage: stages[0], date: '', todo: '', note: '' });

const path = '/api/cabinet';
const itemPath = lead => path + '/' + encodeURIComponent(lead.id);

export const listLeads = api => api(path);

// Владелец определяется по авторизованной сессии. В запрос включаем только поля редактора.
export function saveLead(api, item) {
  const { name, topic, stage, date, todo, note } = item;
  const body = { name: name.trim(), topic: topic.trim(), stage, date, todo, note: note.trim() };
  return item.id
    ? api(itemPath(item), { method: 'PUT', body: { ...body, revision: item.revision } })
    : api(path, { method: 'POST', body });
}

export const removeLead = (api, item) =>
  api(itemPath(item) + '?revision=' + item.revision, { method: 'DELETE' });

export function mergeLead(rows, item) {
  const existing = rows.find(row => row.id === item.id);
  if (!existing) return [item, ...rows];
  if (existing.revision >= item.revision) return rows;
  return rows.map(row => row.id === item.id ? item : row);
}
