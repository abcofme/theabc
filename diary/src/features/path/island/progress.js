import { inspectMoment } from './questions.js';

export const buildings = [
  { id: 'flowers', name: 'Поляна цветов', action: 'Посадить', cost: 2 },
  { id: 'rabbit', name: 'Зайчонок', action: 'Позвать', cost: 3 },
  { id: 'boat', name: 'Лодка у берега', action: 'Спустить', cost: 4 },
  { id: 'tree', name: 'Цветущее дерево', action: 'Вырастить', cost: 5 },
  { id: 'cabin', name: 'Тёплый домик', action: 'Построить', cost: 7 },
];

export function arrive(save, today) {
  const valid = value => buildings.filter(b=>Array.isArray(value) && value.includes(b.id)).map(b=>b.id);
  const items = valid(save?.items);
  const sparks = Number.isSafeInteger(save?.sparks) && save.sparks > 0 ? save.sparks : 0;
  const recent = Array.isArray(save?.days) ? save.days.filter(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)) : [];
  return {
    items, sparks,
    day: today,
    lanterns: save?.day===today && Array.isArray(save.lanterns)
      ? save.lanterns.filter(complete) : [],
    hidden: valid(save?.hidden).filter(id=>items.includes(id)),
    days: Array.from(new Set([...recent, today])).slice(-365),
  };
}

export function changeIsland(state, id) {
  const building = buildings.find(b=>b.id===id);
  if (!building) return state;
  if (state.items.includes(id)) {
    const hidden = state.hidden.includes(id) ? state.hidden.filter(i=>i!==id) : [...state.hidden,id];
    return { ...state, hidden };
  }
  if (state.sparks < building.cost) return state;
  return { ...state, sparks:state.sparks-building.cost, items:[...state.items,id] };
}


function complete(route) {
  return Array.isArray(route) && inspectMoment(route)?.step===null;
}

export function finishMoment(state, route, keep) {
  if (!complete(route)) return state;
  return { ...state, sparks:state.sparks+3, lanterns:keep ? [...state.lanterns, route] : state.lanterns };
}
