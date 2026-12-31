import { matchTests, subjects, themes } from '../../diary/picker.js';
import { hintFor, recommend, situation } from '../../quest/context.js';

// Только редакторские формулировки могут попасть в отправляемую карточку.
// Результаты, текст портрета и личные заметки влияют лишь на порядок тем.
export const depths = ['Легко', 'Лично', 'Глубже'];
const decks = [
  {
    art: 'care',
    title: 'Как быть рядом',
    cues: /поддерж|слуша|слыш|совет|помо[гщ]|эмпати|быть рядом/giu,
    tests: [11, 20, 2],
    questions: [
      'Если день не задался, что тебя порадует больше всего — звонок, смешная картинка или немного тишины?',
      'Как мне понять, когда тебе нужен совет, а когда хочется просто выговориться?',
      'Вспомни момент, когда мы были рядом, но тебе всё равно было одиноко. Чего тогда не хватило?',
    ],
  },
  {
    art: 'everyday',
    title: 'Время для себя',
    cues: /границ|устал|отдых|пауз|напряж|тишин|усталост|перегруз|уедин|сил[ыау]/giu,
    tests: [6, 10, 5, 21, 27],
    questions: [
      'У нас есть свободный час. Что выберешь — погулять, поговорить или молча посмотреть кино?',
      'Как нам сказать друг другу «хочу побыть в одиночестве», чтобы никто не обиделся?',
      'Бывает, что ради меня ты откладываешь важное для себя? Как мы можем по-другому распределить заботы?',
    ],
  },
  {
    art: 'friendship',
    title: 'Когда мы спорим',
    cues: /конфликт|спор|ссор|мирить|обид|несогласи|разноглас|раздраж/giu,
    tests: [13, 14],
    questions: [
      'Если мы никак не выберем фильм, что будем делать — тянуть жребий или смотреть по очереди?',
      'Когда мы спорим, по какому сигналу поймём, что пора сделать перерыв? Когда вернёмся к разговору?',
      'Какие мои слова в споре могут ранить тебя, даже если я этого не замечаю? Как сказать ту же мысль бережнее?',
    ],
  },
  {
    art: 'future',
    title: 'Общие планы',
    cues: /цели|цел[ья]|работ|карьер|мечт|решени|договор|план|команд|професс/giu,
    tests: [4, 12, 16, 17, 18, 19],
    questions: [
      'Какое новое дело тебе было бы интересно попробовать вместе со мной в ближайший месяц?',
      'Когда мы строим планы, что тебе нравится брать на себя, а что хотелось бы поручить мне?',
      'Если однажды наши цели разойдутся, что из того, что между нами есть, ты захочешь сохранить любой ценой?',
    ],
  },
  {
    art: 'memories',
    title: 'Увидеть друг друга',
    cues: /самооцен|себ[ея]|мечт|уверен|желани|волнени|замеча|ценност|признан/giu,
    tests: [3, 8, 9, 15],
    questions: [
      'Какая моя маленькая привычка заставляет тебя улыбаться?',
      'Какая моя фраза помогла тебе поверить в себя? Что в ней оказалось таким важным?',
      'Что в тебе мне ещё только предстоит узнать? Можешь рассказать столько, сколько тебе сейчас комфортно.',
    ],
  },
];

export function deckFor(card) {
  return decks.find(deck => deck.art === card?.topic && deck.questions[card.depth]);
}

export function matchConversation(theme, history, tests, draft, journey = {}) {
  const match = matchTests(theme, history, tests);
  const hint = draft?.trim() ? hintFor(draft) : journey.quest?.hint;
  const { test } = situation(hint, journey.concern ?? journey.quest?.concern, draft);
  return { ...match, best: recommend(match.ranked, history, test) };
}

export function pickConversation({ journey = {}, tests = [], compatibility = '' }) {
  const { quest = {} } = journey;
  const preferred = Number(journey.testId || quest?.focus?.test_id);
  const theme = themes.find(t => t.name === journey.topic || t.ids.includes(preferred));
  const result = tests.find(t => t.passed && t.id === preferred)
    ?? tests.find(t => t.passed && (theme ? theme.ids.includes(t.id) : subjects[t.id]));
  const concern = ['поддержка', 'тишина', 'отдых', 'самооценка'][journey.concern ?? quest?.concern];
  const context = [concern, journey.topic, journey.goal, journey.draft, quest?.focus?.question, quest?.action,
    result?.result_text, ...(result?.diary_questions || [])].join(' ');
  // Заголовки отчётов фиксированные и сами по себе ничего не говорят о паре.
  const body = (compatibility || '').replace(/^#+.*$/gm, '');
  const ranked = decks.map(deck => {
    const matched = body.match(deck.cues)?.length || 0;
    const points = Math.min(3, matched) * 2 + Math.min(3, context.match(deck.cues)?.length || 0)
      + (deck.tests.includes(preferred) ? 3 : 0) + (deck.tests.includes(result?.id) ? 2 : 0);
    return { ...deck, matched, points };
  // В отчёте начинаем с темы пары. Среди совпадений учитываем и личный маршрут.
  }).sort((a, b) => Number(!!b.matched) - Number(!!a.matched) || b.points - a.points);
  // Глубина всегда остаётся выбором обоих. Без подсказок предлагаем лёгкое начало.
  const suggested = Number(!!result) + Number(!!ranked[0].matched);
  return { ranked, result, suggested };
}

export function messageFor(deck, depth) {
  const intro = ['Есть минутка поболтать?', 'Хочешь обсудить кое-что личное?', 'Можно задать непростой вопрос? Если сейчас не хочется, можно пропустить.'];
  // Ссылка входит в сам текст, чтобы мессенджер не отправил её отдельно.
  const source = 'Отправлено из «Азбуки Я»\nhttps://abcofme.ru/';
  return [intro[depth], deck.questions[depth], source].join('\n\n');
}
