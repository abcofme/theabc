import { diaryTopic } from '../tests/diaryTopics.js';
import { FEW_ENTRIES } from '../reports/reportHelpers.js';
import { splitMemory, standSteps } from './standAttempts.js';

const daily = [
  'Какой момент сегодня хочется запомнить?',
  'Когда сегодня было легко оставаться собой?',
  'Что сегодня заняло больше сил, чем ожидалось?',
  'Какой разговор хочется продолжить?',
  'Какая мелочь сегодня изменила твоё настроение?',
  'На что тебе хотелось бы найти время завтра?',
  'В какой момент тебе было особенно спокойно?',
  'Что сегодня получилось по-твоему?',
  'Какую мысль хочется оставить здесь до утра?',
  'Чего тебе сегодня хотелось больше всего?',
  'Какой момент дня хочется прожить чуть медленнее?',
];

// Ищем упоминания, не приписывая человеку мотив или результат события.
// Более конкретные темы идут первыми. У одной записи может быть несколько тем.
const themes = [
  ['Просьба', / (просьб|попрос|просил|просит |просят )/, [21, 10], 'Что для тебя было важно в этой просьбе?'],
  ['Спор', / (спор(?!т)|ссор|поссор|поспор|конфликт)/, [13], 'Что в тот момент хотелось донести до другого человека?'],
  ['Переписка', / (переписк|сообщени|чат)/, [2, 11], 'Какая фраза из переписки запомнилась тебе больше всего?'],
  ['Прогулка', / (прогулк|прогуля|гуля|погуля)/, [6, 9], 'Что ты замечаешь вокруг, когда идёшь пешком?'],
  ['Сон', / (сон |сна |сном |спал[аи]? |усну|засну|бессонниц|проснул)/, [6], 'Каким было твоё первое ощущение после пробуждения?'],
  ['Отдых', / (отдых|отдох|выходн|перерыв|отпуск)/, [6, 27], 'Как ты понимаешь, что получилось отдохнуть?'],
  ['Помощь', / (помощ|помог(?!ает |ают |ло )|помочь )/, [21, 10], 'Какая поддержка в тот момент была бы кстати?'],
  ['Работа', / (работ|рабоч|коллег|начальни|совещани|созвон|дедлайн|офис)/, [18, 12, 17], 'На какую задачу тебе хотелось потратить больше времени?'],
  ['Учёба', / (учеб|учил[аи]?сь |урок|экзамен|лекци|заняти)/, [16, 8], 'Что тебе захотелось понять чуть глубже?'],
  ['Семья', / (мам(ой|[аеуы]) |пап(ой|[аеуы]) |родител|семь[яеию] |дети |ребенк)/, [20], 'Какой момент с близкими хочется запомнить?'],
  ['Друзья', / (друз|подруг|с другом |друг )/, [10, 20], 'В какой момент было особенно легко общаться?'],
  ['Разговор', / (разговор|поговор|бесед|обсужд|обсуд|встреч)/, [11, 2, 15], 'Что хотелось сказать, даже если слова не нашлись сразу?'],
  ['Выбор', / (выбор|выбра|решени|сомнева)/, [19], 'Что для тебя было важнее всего при выборе?'],
  ['Усталость', / (устал|устаю|устат|нет сил |сил нет |выгор|вымот)/, [6, 5], 'Как ты замечаешь, что силы на исходе?'],
];

function describe(entry) {
  if (!entry || entry.portrait_match_score < 0) return null;
  const text = ' ' + [entry.event, entry.reaction, entry.addition, entry.journey?.note]
    .join(' ').toLowerCase().replaceAll('ё', 'е').replace(/[^а-я]+/g, ' ') + ' ';
  // До разбора нет серверной отметки. При явном сигнале опасности пропускаем запись целиком.
  if (!text.trim() || /суицид|самоубий|самоповреж|селфхарм|умереть| убить |убью|насили|избиен|избил|бьет меня|меня бьют|не хочу жить|не хочется жить|покончить с собой|вскрыть вены|вред себе|себе вред/.test(text)) return null;
  return { id: entry.id, date: entry.date, journey: entry.journey, topics: themes.filter(([, pattern]) => pattern.test(text)) };
}

export function situationLabel(entry) {
  return describe(entry)?.topics[0]?.[0] ?? 'Запись';
}

function resultCaption(test) {
  const { topic, sheet } = diaryTopic(test.id);
  const result = test.result_text?.trim().split('\n')[0].replace(/^#+\s*|\*\*/g, '').trim();
  if (!sheet) return 'Вопрос из результата теста.';
  if (!result || result.length > 78 || /[<>@]|^балл:|диагноз|суицид|^результат|^https?:/i.test(result)) return `Вопрос из теста ${topic}.`;
  return `В тесте ${topic} — «${result.replace(/\.$/, '')}».`;
}

// Две разные даты предпочтительнее двух записей за один день.
function pair(items) {
  if (items.length < 2) return items;
  const [first, second] = items;
  return [first, items.find(e => e.date !== first.date) ?? second];
}
const sources = items => ({ dates: [...new Set(items.map(e => e.date))], entryIds: items.map(e => e.id) });

export function weekCards(entries, profile, today) {
  const day = Math.floor(Date.parse(today) / 86400000);
  const cards = [
    { id: 'day', title: 'Карта дня', context: 'Можно ответить одной фразой.', question: daily[day % daily.length] },
  ];
  const notes = entries.map(describe).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const tests = (profile?.categories ?? []).flatMap(c => c.tests).filter(t => t.passed && t.diary_questions?.length);

  for (const complete of [false, true]) {
    const note = notes.find(e => e.journey?.step && Boolean(e.journey.outcome) === complete);
    if (!note) continue;
    cards.push({
      id: `step-${note.id}`, title: complete ? 'После шага' : 'Твой шаг', ...sources([note]),
      context: complete ? `Твоя отметка после шага — «${note.journey.outcome}».` : 'В этой записи есть шаг, который тебе захотелось попробовать.',
      question: complete ? 'Что из этого опыта хочется взять с собой?' : 'Был ли уже случай попробовать? Как всё прошло?',
    });
  }

  const energy = notes.filter(e => e.journey?.energy && e.topics.length);
  const first = energy[0];
  const other = energy.find(e => e.topics[0] !== first.topics[0] && e.journey.energy !== first.journey.energy);
  if (other) {
    cards.push({
      id: 'energy', title: 'Как менялись силы', ...sources([first, other]),
      context: [first, other].map(e => `${e.topics[0][0]} — сил стало ${e.journey.energy.toLowerCase()}.`).join(' '),
      question: 'Что в этих двух ситуациях могло повлиять на запас сил?',
    });
  }

  const topics = new Set(notes.flatMap(e => e.topics));
  const compared = new Set();
  for (const theme of topics) {
    const [label, , , question] = theme;
    const matches = pair(notes.filter(e => e.topics.includes(theme)));
    const key = matches.map(e => e.id).join('-');
    if (matches.length === 2 && !compared.has(key)) {
      compared.add(key);
      const shared = matches[0].topics.find(t => t !== theme && matches[1].topics.includes(t));
      const link = shared ? `В обеих записях рядом оказались две темы — «${label}» и «${shared[0]}».`
        : `В обеих записях есть тема «${label}».`;
      const [a, b] = matches.map(e => e.journey?.energy);
      cards.push({
        id: `pair-${label}`, title: 'Два эпизода', ...sources(matches),
        context: link + (a && b ? ` Сил после — «${a}» и «${b}».` : ''),
        question: a && b && a !== b ? 'Что могло по-разному повлиять на твои силы?' : 'Что в твоей реакции повторилось, а что было иначе?',
      });
    } else {
      cards.push({ id: `theme-${label}`, title: label, context: 'Вспомни эту ситуацию.', ...sources([matches[0]]), question });
    }
  }

  const related = tests.map(test => {
    const topic = e => e.topics.find(t => t[2].includes(test.id));
    const matches = pair(notes.filter(e => e.journey?.test_id === test.id || topic(e)));
    const labels = new Set(matches.map(e => topic(e)?.[0] ?? e.topics[0]?.[0]).filter(Boolean));
    return { test, matches, labels };
  });
  // При большом каталоге сохраняем место для вопросов о самих записях.
  related.sort((a, b) => b.matches.length - a.matches.length);
  for (const { test, matches, labels } of related.slice(0, 3)) {
    const questions = test.diary_questions;
    const question = questions[(day + test.id) % questions.length];
    const topics = [...labels].map(s => `«${s}»`).join(' и ');
    const context = topics ? `В ${matches.length === 2 ? 'записях' : 'записи'} — ${topics}. ` : '';
    cards.push({
      id: `test-${test.id}`, title: ['К результату теста', 'Тест и запись', 'Тест и две записи'][matches.length],
      context: context + resultCaption(test), question, focus: { test_id: test.id, question },
      ...(matches.length && sources(matches)),
    });
  }
  for (let i = 1; cards.length < 3; i++) {
    cards.push({ id: `prompt-${i}`, title: 'С чего начать', context: 'Можно выбрать один момент дня.', question: daily[(day + i) % daily.length] });
  }
  return cards;
}

// Для обзора предпочитаем сравнение двух конкретных записей. Вопрос дня
// остаётся первым при обычном открытии карты.
export function weekPrompt(cards) {
  return cards.find(c => c.id.startsWith('pair-'))
    ?? cards.find(c => c.focus && c.entryIds?.length)
    ?? cards.find(c => c.entryIds?.length)
    ?? cards.find(c => c.focus)
    ?? cards[0];
}

// Вызывается по нажатию «Другая карта». Сначала показываем связи,
// затем остальные вопросы, без повторов до исчерпания колоды.
export function drawCard(deck, history, current) {
  const available = deck.filter(c => c !== current && !history.includes(c.id));
  const rest = available.length ? available : deck.filter(c => c !== current);
  if (!rest.length) return history;
  const insights = rest.filter(c => c.ai);
  const related = rest.filter(c => c.dates?.length && (c.focus || c.id.startsWith('pair-')));
  const pool = insights.length ? insights : related.length ? related : rest;
  const next = pool[Math.floor(Math.random() * pool.length)];
  return [...(available.length ? history : [current.id]), next.id];
}

export function standPriority(entry) {
  return entry.portrait_match_score < 0 ? null : entry.journey?.priority?.value?.trim();
}

// В знакомстве отчёт может появиться раньше пятой записи. Принять задание
// тоже можно сразу, но уточнением считаем ответ человека, а не само принятие.
export function standLevels(profile, week, log) {
  const intro = profile?.intro ?? {};
  const clarified = week.some(entry => {
    const j = entry.journey;
    return entry.addition?.trim() || j?.note?.trim() || j?.fit || j?.wish || j?.energy || standPriority(entry) || j?.outcome;
  });
  return [
    Boolean(profile?.passed_tests > 0 || profile?.categories?.some(c => c.has_test_result || c.tests.some(t => t.passed))),
    Boolean(intro.has_entry || week.length),
    Boolean(clarified || intro.has_outcome || standSteps(Object.values(log ?? {})).some(row => row.outcome)),
    week.length >= FEW_ENTRIES,
    Boolean(intro.has_report),
  ];
}

// При неизвестной теме не придумываем название, но даём вернуться к событию.
// Текст виден только по нажатию «Вспомнить запись» в самой карте.
export function standDeck(week, profile, today) {
  // test_id хранит, откуда открыли редактор. Для сопоставления на полигоне
  // нужна общая тема в словах автора, без текста кнопок и вопроса теста.
  const saved = new Map();
  const entries = week.filter(Boolean).map(entry => {
    const { text, attempts } = splitMemory(entry.addition);
    const journey = { ...entry.journey };
    delete journey.test_id;
    if (!journey.step && attempts.length) {
      const attempt = attempts.at(-1);
      saved.set('step-' + entry.id, attempt);
      Object.assign(journey, attempt);
    }
    return { ...entry, addition: text, journey };
  });
  const deck = weekCards(entries, profile, today);
  for (const card of deck) {
    const attempt = saved.get(card.id);
    if (!attempt) continue;
    card.attempt = attempt;
    card.context = attempt.step;
    card.question = attempt.outcome === 'Стало легче' ? 'Что из этого хочется повторить?'
      : attempt.outcome === 'Стало труднее' ? 'Что могло бы сделать этот шаг проще?'
      : 'Что хочется попробовать по-другому?';
  }
  const notes = entries.map(describe).filter(Boolean);
  const marked = notes.filter(standPriority);
  const normalize = value => value?.toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').replace(/^[ .!]+|[ .!]+$/g, '');
  for (const note of marked) {
    const { topic, value } = note.journey.priority;
    const other = marked.find(e => e.id !== note.id && normalize(topic) && normalize(e.journey.priority.topic) === normalize(topic));
    if (!other) continue;
    const same = normalize(other.journey.priority.value) === normalize(value);
    deck.push({
      id: 'choices-' + note.id + '-' + other.id, title: 'Два решения', ...sources([note, other]),
      context: same ? 'В двух записях на одну тему совпал и приоритет.' : 'Тема одна, а приоритеты разные.',
      question: same ? 'Что помогло тебе оба раза выбрать главное?' : 'Что во второй раз стало важнее и почему?',
    });
    break;
  }
  if (notes.length && !deck.some(c => c.entryIds)) {
    deck.push({
      id: 'note-' + notes[0].id, title: 'Твоя запись', ...sources([notes[0]]),
      context: 'Вернёмся на минуту к этому моменту.',
      question: 'Что сейчас хочется добавить к этой истории?',
    });
  }
  return deck;
}

// В начале колоды — сопоставление из доступных данных. При нескольких
// подходящих картах меняем первую раз в день, не сбрасывая выбор при рендере.
export function standFirst(deck, today) {
  const local = deck.filter(c => !c.ai);
  const matches = local.filter(c => c.entryIds?.length > 1 || (c.entryIds?.length && c.focus));
  const index = Math.floor(Date.parse(today) / 86400000);
  return matches.length ? matches[index % matches.length] : weekPrompt(local);
}

export function standPraise(card, count, stars) {
  if (card.ai || card.attempt) return '';
  if (card.id.startsWith('choices-')) return 'Вот и два выбора для сравнения!';
  if (card.id.startsWith('pair-')) return 'Есть повтор! Сравним?';
  if (card.id === 'energy') return 'Есть две отметки о силах!';
  if (card.focus && card.entryIds?.length) return 'Общая тема с тестом';
  if (stars && card.id.startsWith('step-') && card.title === 'После шага') return 'Звезда за попытку твоя!';
  if (count >= FEW_ENTRIES) return 'Ура, неделя собрана!';
  if (stars) return stars === 1 ? 'Есть звезда за попытку!' : 'Звёзды за попытки твои!';
  if (card.focus) return 'Тест пройден!';
  if (count === 1 && card.entryIds) return 'Первая запись недели есть!';
  return '';
}

export function standObservation(deck) {
  const choices = deck.find(c => c.id.startsWith('choices-'));
  if (choices) return choices.context;
  const pair = deck.find(c => c.id.startsWith('pair-'));
  if (pair) return 'В двух записях — «' + pair.id.slice(5) + '».';
  const energy = deck.find(c => c.id === 'energy');
  if (energy) return energy.context;
  const events = deck.filter(c => c.id.startsWith('theme-'));
  const first = events[0];
  if (first) {
    const another = events.find(c => c.entryIds[0] !== first.entryIds[0]);
    return another ? 'Две темы — «' + first.title + '» и «' + another.title + '».' : 'Вижу в записи тему «' + first.title + '».';
  }
  return '';
}
