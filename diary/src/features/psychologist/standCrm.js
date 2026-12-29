// Демозаявки живут только в этом браузере. Имена и темы выбираются из примеров.
export const stages = ['Новая', 'В работе', 'Завершена'];
export const topics = [
  'Свободнее говорить о чувствах',
  'Отдыхать без чувства вины',
  'Научиться просить о поддержке',
  'Спокойнее отстаивать свои границы',
  'Оставлять время для себя',
];
export const nextSteps = ['Не выбран', 'Уточнить запрос', 'Согласовать время', 'Предложить упражнение', 'Собрать обратную связь'];
export const groupId = 'guest';
export const noteLimit = 280;

const aliases = { masha: 'Маша', kolya: 'Коля', [groupId]: 'Участник из чата' };
export const alias = id => Object.hasOwn(aliases, id) ? aliases[id] : 'Пример №' + id;
const lead = (id, topic, stage = stages[0]) => ({ id, topic, stage, date: '', todo: nextSteps[0], note: '' });
const examples = () => [lead('masha', topics[0], stages[1]), lead('kolya', topics[1])];
export const newLead = rows => lead(1 + rows.reduce((max, row) =>
  Number.isInteger(row.id) ? Math.max(row.id, max) : max, 0), topics[2]);

export function bookGroup(rows, booked) {
  const hasBooking = rows.some(item => item.id === groupId);
  if (booked === hasBooking) return rows;
  return booked ? [lead(groupId, topics[2]), ...rows] : rows.filter(item => item.id !== groupId);
}

export function saveLead(rows, item) {
  return rows.some(row => row.id === item.id)
    ? rows.map(row => row.id === item.id ? item : row)
    : [item, ...rows];
}

export const leadsKey = owner => 'azbuka-test:crm:v1:' + owner;
const validOwner = owner => Number.isSafeInteger(owner) && owner < -1;
const validRow = item => item && (Object.hasOwn(aliases, item.id) || (Number.isSafeInteger(item.id) && item.id > 0))
  && topics.includes(item.topic) && stages.includes(item.stage) && nextSteps.includes(item.todo)
  && typeof item.note === 'string' && item.note.length <= noteLimit
  && (item.date === '' || (typeof item.date === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(item.date) && Number.isFinite(Date.parse(item.date))));

export function readLeads(owner) {
  if (!validOwner(owner)) return { rows: examples(), stored: false };
  try {
    const raw = localStorage.getItem(leadsKey(owner));
    const rows = raw === null ? examples() : JSON.parse(raw);
    if (Array.isArray(rows) && rows.every(validRow) && new Set(rows.map(row => row.id)).size === rows.length) {
      return { rows, stored: true };
    }
  } catch { /* Хранилище недоступно. Примеры по-прежнему можно редактировать. */ }
  return { rows: examples(), stored: false };
}

export function writeLeads(owner, rows) {
  if (!validOwner(owner) || !rows.every(validRow)) return false;
  try {
    localStorage.setItem(leadsKey(owner), JSON.stringify(rows));
    return true;
  } catch { return false; }
}
