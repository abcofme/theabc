import { inspectMoment } from './questions.js';

// Точки закрепки зависят от вопроса. Ветка с уточнением делит участок
// нити между вопросами, пропущенная отдаёт его следующему ответу.
const ends = { topic:.10, place:.19, event:.29, thought:.39, evidence:.47,
  feel:.56, sense:.62, then:.69, wish:.80, action:.9, now:1 };
const palette = ['#ff777a','#50d3c7','#ffb651',import.meta.env?.BASE_URL === '/test/' ? '#ff8ba6' : '#b99bff','#8bd772','#7ab7ff'];

export function threads(step) {
  const offset = Object.keys(ends).indexOf(step.id);
  return [...step.choices, ...step.more].map((c,i) => ({
    ...c, color:c.color || palette[(i + offset) % palette.length],
  }));
}

export function pattern(route, options) {
  route = inspectMoment(route, options)?.shortened ?? route;
  let from = 0;
  return route.map((id,i) => {
    const { step } = inspectMoment(route.slice(0,i), options);
    const { color } = threads(step).find(c => c.id === id);
    const final = step.id === 'action' && !inspectMoment(route.slice(0,i+1), options).step;
    const row = { from, to:final ? 1 : ends[step.id], color };
    from = row.to;
    return row;
  });
}

// В подборке хранятся только законченные разборы, оставленные явно.
export function heartsForDay(saved, today) {
  if (saved?.day !== today || !Array.isArray(saved.hearts)) return [];
  return saved.hearts.filter(path => Array.isArray(path) && inspectMoment(path)?.step === null);
}
