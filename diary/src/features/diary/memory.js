import { NO_ANALYSIS_SCORE, newestEntryFirst } from './utils.js';

// Отметки ставит сам человек. Оценка дня и ответ ИИ ничего не говорят об исходе конкретного события.
export const TOPICS = {
  effective_reactions: {
    question: 'Удалось то, чего хотелось в этой ситуации?',
    choices: ['Да', 'Частично', 'Нет'],
    labels: ['Цель достигнута', 'Получилось отчасти', 'Цель не достигнута'],
    next: 'Запиши и обычный день. Сравним, как меняется итог, когда в похожей ситуации ты действуешь иначе.',
    compare: ['Одинаковый итог. А как различались твои действия?', 'Похожая ситуация, разные итоги. Что менялось в твоей реакции?'],
    promise: 'В отчёте увидишь, какие реакции помогли, а какие помешали твоим планам.',
    action: 'Сделаю паузу перед ответом и уточню, что от меня ждут.',
    followUp: 'Что получилось? Удалось ли приблизиться к своей цели?',
    test: { id: 13, title: 'Тест Лири', why: 'Как ты обычно ведёшь себя в общении?' },
    demo: {
      question: 'Дважды просили о правках перед уходом. Сколько раз пришлось задержаться?',
      options: ['Ни разу', 'Один раз', 'Дважды'], answer: 1,
      quotes: [['Пн', 'Сразу соглашаюсь. Ухожу позже.'], ['Чт', 'Уточняю срок, договариваемся на утро. Ухожу вовремя.']],
      insight: 'Без четверга запомнилась бы только задержка. А ведь во второй раз удалось договориться.',
    },
  },
  repeating_events: {
    question: 'Когда это произошло?',
    choices: ['Утром', 'Днём', 'Вечером', 'Ночью'],
    next: 'Когда это случится снова, отметь время. Сравним, в каких обстоятельствах событие повторяется.',
    compare: ['Время совпало. Что ещё общего у этих случаев?', 'Время разное. Что объединяет эти случаи?'],
    promise: 'Отчёт покажет, что повторяется в записях и как это может быть связано с результатами тестов.',
    action: 'В следующий раз отмечу, что происходило прямо перед этим.',
    followUp: 'Что повторилось? Что на этот раз было иначе?',
    test: { id: 5, title: 'Тест на копинг-стратегии', why: 'Как ты справляешься с повторяющимися трудностями?' },
    demo: {
      question: 'В понедельник и четверг снова попросили о правках. Что совпало в оба дня?',
      options: ['Время', 'Задержка', 'Ничего'], answer: 0,
      quotes: [['Пн', 'Перед уходом просят поправить слайд. Задерживаюсь.'], ['Чт', 'Снова правка перед уходом. Переносим на утро.']],
      insight: 'Просьба оба раза пришла перед уходом. Задержаться пришлось только в понедельник.',
    },
  },
  energy: {
    question: 'Как изменился запас сил после этого занятия?',
    choices: ['Больше', 'Так же', 'Меньше'],
    labels: ['Сил прибавилось', 'Столько же сил', 'Сил стало меньше'],
    next: 'В другой день запиши, что тебя увлекло и сколько сил осталось после. Это могут быть разные ощущения.',
    compare: ['Запас сил изменился похоже. А оба занятия увлекли?', 'Силы изменились по-разному. За каким делом время пролетело незаметно?'],
    promise: 'Отчёт сопоставит увлечённость и запас сил с занятиями из дневника и результатами профориентации.',
    action: 'Сделаю паузу в середине занятия и отмечу, сколько сил останется.',
    followUp: 'Удалось увлечься? Сколько сил было до занятия и сколько осталось после?',
    test: { id: 16, title: 'Опросник Климова', why: 'Какие занятия тебе ближе?' },
    demo: {
      question: 'Дважды время пролетело незаметно. Сколько раз сил стало больше?',
      options: ['Ни разу', 'Один раз', 'Дважды'], answer: 1,
      quotes: [['Вт', 'Показываю новичку, как оформить заявку. Сил было 3 из 5, стало 4.'], ['Пт', 'Два часа верстаю схему. Сил было 4 из 5, стало 2.']],
      insight: 'Оба дела увлекли. Сил прибавилось только после помощи коллеге.',
    },
  },
  competence: {
    question: 'У кого получилось благодаря твоим действиям?',
    choices: ['У меня', 'У других', 'Вместе'],
    labels: ['Удалось мне', 'Получилось у других', 'Справились вместе'],
    next: 'Запиши и маленькую победу. Что именно ты делаешь и какой результат это даёт?',
    compare: ['Похожий результат. Какой навык пригодился оба раза?', 'Результаты разные. Что из твоих действий пригодилось в обоих случаях?'],
    promise: 'Отчёт соберёт твои достижения и покажет, какие сильные стороны видны в конкретных поступках.',
    action: 'Попробую применить тот же навык в новой ситуации.',
    followUp: 'Что именно удалось сделать? Какой результат ты замечаешь?',
    test: { id: 12, title: 'Методика КОС', why: 'Как ты общаешься и организуешь дела?' },
    demo: {
      question: 'Дважды ты объясняешь задачу по шагам. Сколько человек потом справились сами?',
      options: ['Никто', 'Один', 'Двое'], answer: 2,
      quotes: [['Вт', 'Разбираем с новичком первую заявку. Вторую он оформляет сам.'], ['Сб', 'Показываю папе, как внести показания. Второй счётчик он вносит сам.']],
      insight: 'Дома и на работе пригодилось одно умение — объяснять сложное по шагам.',
    },
  },
};

export const DEFAULT_TOPIC = 'effective_reactions';
export const isTopic = key => Object.hasOwn(TOPICS, key);

export const entryText = entry => [entry.event, entry.reaction, entry.addition].filter(Boolean).join('\n');
export const playable = entry => entry && entry.portrait_match_score !== NO_ANALYSIS_SCORE && !!entryText(entry).trim();

export function candidates(entries, from, today, day) {
  return entries.filter(e => (e.date === day || (e.date >= from && e.date <= today)) && playable(e))
    .sort((a, b) => Number(b.date === day) - Number(a.date === day) || b.date.localeCompare(a.date) || newestEntryFirst(a, b));
}

// Сохраняем только ссылку и ответ, не копируем тексты записей в хранилище браузера.
export function markEntry(pair, entry, choice) {
  const other = pair.filter(m => m.date !== entry.date && m.id !== entry.id).slice(-1);
  return [...other, { id: entry.id, date: entry.date, choice }];
}

export function forgetEntry(pairs, id) {
  const next = {};
  for (const [key, pair] of Object.entries(pairs)) {
    const rest = pair.filter(mark => mark.id !== id);
    if (rest.length) next[key] = rest;
  }
  return next;
}

export function nextForGoal(entries, goal) {
  return goal && entries.find(e => e.id > goal.after && e.date >= goal.since && !goal.skipped?.includes(e.id));
}

export function otherDays(entries, pair) {
  return entries.filter(entry => !pair.some(mark => mark.date === entry.date));
}

const storageKey = owner => 'diary_memory_v1_' + owner;
const validDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
const validId = id => Number.isSafeInteger(id) && id > 0;
export function readMemory(owner) {
  const state = { topic: DEFAULT_TOPIC, pairs: {}, hidden: false, goal: null };
  if (!owner) return state;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(owner)));
    if (isTopic(saved?.topic)) state.topic = saved.topic;
    state.hidden = saved?.hidden === true;
    const goal = saved?.goal;
    if (isTopic(goal?.topic) && typeof goal.text === 'string' && goal.text.trim() && goal.text.length <= 240
      && validDate(goal.since) && (validId(goal.after) || goal.after === 0)) {
      state.goal = { ...goal, skipped: Array.isArray(goal.skipped) ? goal.skipped.filter(validId) : [] };
    }
    for (const [key, pair] of Object.entries(saved?.pairs || {})) {
      if (!isTopic(key) || !Array.isArray(pair)) continue;
      for (const m of pair) {
        if (validId(m?.id) && validDate(m.date) && Number.isInteger(m.choice) && TOPICS[key].choices[m.choice]) {
          const marks = markEntry(state.pairs[key] || [], m, m.choice);
          if (m.seen === true) marks.at(-1).seen = true;
          state.pairs[key] = marks;
        }
      }
    }
  } catch { /* Хранилище может быть отключено. */ }
  return state;
}

export function writeMemory(owner, state) {
  if (!owner) return false;
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(state));
    return true;
  } catch { return false; }
}
