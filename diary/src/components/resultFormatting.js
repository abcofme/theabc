const diaryHeadings = [
  'Зеркало', 'Мои предположения', 'Что можно дополнить',
  'Могу предложить попробовать', 'Что проверить после',
];
const legacyHeadings = new Set([
  ...diaryHeadings,
  'Личность', 'Устойчивые черты личности', 'Поведенческие паттерны',
  'Система ценностей', 'Внутренние барьеры', 'Сильные стороны', 'Зоны роста',
  'Главный паттерн', 'Как это связано с вашим Портретом', 'Краткий вывод',
  'Зоны эффективности', 'Что наполняет', 'Что истощает', 'Ваша настоящая сила',
]);
const legacyLabels = new Set(['Тип личности', 'Реакция на стресс', 'Принятие решений', 'Стиль продуктивности', 'Адаптация к изменениям', 'Поведение в конфликте']);
const testHeadings = new Set([
  'Уровень процессов возбуждения', 'Уровень процессов торможения',
  'Уровень подвижности нервных процессов', 'Уравновешенность по силе',
]);
const testTypes = new Set([
  'Холерик', 'Сангвиник', 'Флегматик', 'Меланхолик',
  'Природа', 'Техника', 'Человек', 'Знаковые системы', 'Художественные образы',
  'Демонстративный тип', 'Застревающий тип', 'Педантичный тип', 'Возбудимый тип',
  'Гипертимный тип', 'Дистимический тип', 'Тревожный тип', 'Экзальтированный тип',
  'Эмотивный тип', 'Циклотимный тип',
]);

function isStandaloneTestHeading(lines, index) {
  const line = lines[index];
  const title = line.trim().replace(/:$/, '');
  if (!title || title.length > 160 || title.split(/\s+/).length > 18 ||
    /^\s/.test(line) || /[.!?…;,]$/.test(title) || /[*`|]/.test(title) ||
    /^(?:[#>•●+-]|\d+[.)]\s)/.test(title) || (index > 0 && lines[index - 1].trim())) return false;
  const body = lines.slice(index + 1).find(item => item.trim())?.trim();
  return !!body && !/^(?:[#>•●+*-]|\d+[.)]\s|`{3,}|~{3,})/.test(body) && /[.!?…]/.test(body);
}

function inlineTestHeading(lines, index) {
  const line = lines[index].trim();
  if ((index > 0 && lines[index - 1].trim()) || /^(?:[-*+•●]|\d+[.)])\s/.test(line)) return null;
  const match = /^([^:\n]{3,160}):\s+(.+)$/.exec(line);
  if (!match || /[.!?;*`<>|]/.test(match[1]) || match[1].split(/\s+/).length > 18 ||
    (match[1].match(/\(/g)?.length || 0) !== (match[1].match(/\)/g)?.length || 0)) return null;
  return match;
}

// Сохраненные ответы могут содержать обычные строки вместо Markdown-заголовков.
// В тестах также распознаём отдельную строку заголовка перед описанием.
export function formatResultText(content, titles = [], { testResult = false, reply = false } = {}) {
  let text = String(content ?? '').replace(/\r\n?/g, '\n').trim();
  const wrapped = /^```(?:markdown|md)\s*\n([\s\S]*?)\n```$/.exec(text);
  if (wrapped) text = wrapped[1];
  let fence = null;
  const lines = text.split('\n');
  const formatted = lines.map((line, index) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return line;
    }
    if (fence || /^\s{4}/.test(line) || /^\s*#/.test(line)) return line;
    if (testResult) {
      // Старые тесты хранят заголовки шкал с «•», а тип — первым предложением.
      const plain = line.trim().replace(/^[•●-]\s+/, '');
      if (testHeadings.has(plain.replace(/:$/, ''))) return `\n## ${plain.replace(/:$/, '')}\n`;
      const typed = /^([^.!?]+)\.\s+(.+)$/.exec(plain);
      if (typed && testTypes.has(typed[1])) return `\n## ${typed[1]}\n\n${typed[2]}\n`;
      const inline = inlineTestHeading(lines, index);
      if (inline) return `\n## ${inline[1].trim()}\n\n${inline[2]}\n`;
      if (isStandaloneTestHeading(lines, index)) return `\n## ${plain.replace(/:$/, '')}\n`;
    }
    const labeled = /^(?:\d+[.)]\s+)?(?:\*\*(.+?)\*\*\s*[:—–-]?\s+|([^:*]+?)\s*[:—–-]\s+)(.+)$/.exec(line.trim());
    if (labeled) {
      const name = (labeled[1] || labeled[2]).replace(/:$/, '');
      if (legacyHeadings.has(name)) return `\n## ${name}\n\n${labeled[3]}\n`;
      if (legacyLabels.has(name)) return `\n**${name}:** ${labeled[3]}\n`;
    }
    const plain = line.trim().replace(/^\d+[.)]\s+/, '').replace(/:$/, '');
    const bold = /^\*\*(.+?)\*\*:?$/.exec(plain);
    const title = bold?.[1].replace(/:$/, '') || plain;
    if (legacyHeadings.has(title) || (!reply && bold && title.length <= 100)) return `\n## ${title}\n`;
    return line.replace(/^(\s*)[•●]\s+/, '$1- ').replace(/^(\s*\d+)\)\s+/, '$1. ');
  }).join('\n');
  const firstHeading = /^\s*#{1,2}\s+(.+?)\s*\n/.exec(formatted);
  if (firstHeading && titles.some(title => title?.trim().toLocaleLowerCase('ru') === firstHeading[1].trim().toLocaleLowerCase('ru'))) {
    return formatResultText(formatted.slice(firstHeading[0].length).trim(), [], { testResult, reply });
  }
  return formatted;
}

const sentenceSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ru', { granularity: 'sentence' }) : null;
const newTopic = /^(?:Однако|При этом|Вместе с тем|В то же время|Вам |Тебе |Для вас |Для тебя |Ваш[а-яё]* (?:главн|основн|ключев)|Тво[а-яё]* (?:главн|основн|ключев)|Рекоменд|Совет)/i;

function splitSentences(value) {
  return sentenceSegmenter
    ? Array.from(sentenceSegmenter.segment(value), item => item.segment.trim())
    : value.replace(/([.!?][»”"')\]]*)\s+(?=[А-ЯЁA-Z«“„"])/g, '$1\n').split('\n').map(item => item.trim());
}

function proseParagraphs(value) {
  const sentences = splitSentences(value);
  const paragraphs = [];
  let current = '';
  let count = 0;
  for (const sentence of sentences) {
    if (value.length >= 260 && current && (newTopic.test(sentence) || count >= 2 || current.length + sentence.length > 240)) {
      paragraphs.push(current);
      current = '';
      count = 0;
    }
    current += (current ? ' ' : '') + sentence;
    count += 1;
  }
  if (current) paragraphs.push(current);
  return paragraphs;
}

// Обычные сохранённые результаты тоже получают абзацы и акценты.
// Работаем с текстовыми узлами Markdown: ссылки, списки, код и таблицы не меняем.
export function remarkTestProse() {
  return tree => {
    tree.children = tree.children.flatMap(node => {
      if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'text') return node;
      const value = node.children[0].value;
      const paragraphs = proseParagraphs(value);
      return paragraphs.map(text => {
        const summary = /^((?:(?:Ваш[а-яё]*|Тво[а-яё]*)\s+)?(?:главн[а-яё]*|основн[а-яё]*|ключев[а-яё]*)\s+[^.!?—–:\n]{1,70})\s*([—–:])\s+(.+)$/iu.exec(text);
        const recommendation = /^((?:Вам|Тебе)\s+(?:подходят|подойдут|полезны|помогут|нужен|нужна|нужно|нужны)[^,.:!?]{0,55})(?=[,:])/i.exec(text);
        const label = (summary?.[1] || recommendation?.[1])?.trimEnd();
        return {
          ...node,
          ...(paragraphs.length > 1 ? { position: undefined } : {}),
          children: label ? [
            { type: 'strong', children: [{ type: 'text', value: label }] },
            { type: 'text', value: text.slice(label.length) },
          ] : [{ type: 'text', value: text }],
        };
      });
    });
  };
}

// «**Реакция на стресс** — пояснение» становится заметным подписанным абзацем.
// Внутритекстовые выделения и обычные абзацы остаются на своих местах.
export function remarkResultLabels({ blocks = false } = {}) {
  return function transform(tree) {
    const visit = node => {
      if (node.type === 'paragraph') {
        const [label, body] = node.children || [];
        const title = label?.type === 'strong' && label.children?.every(child => child.type === 'text')
          ? label.children.map(child => child.value).join('') : '';
        if (title && title.length <= 100 && body?.type === 'text' &&
          (/^\s*[:—–-]\s+/.test(body.value) || /:$/.test(title))) {
          body.value = body.value.replace(/^\s*[:—–-]\s+/, '');
          node.data = { ...node.data, hProperties: { ...node.data?.hProperties, className: ['result-detail'] } };
          if (blocks) {
            body.value = body.value.trimStart();
            const children = node.children.slice(1);
            node.type = 'blockquote';
            node.data.hName = 'aside';
            node.children = [
              { type: 'heading', depth: 3, children: label.children, position: label.position || node.position },
              { type: 'paragraph', children, position: node.position },
            ];
          }
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

function addClass(node, className, properties = {}) {
  const previous = node.data?.hProperties || {};
  const classes = Array.isArray(previous.className) ? previous.className : previous.className ? [previous.className] : [];
  node.data = { ...node.data, hProperties: { ...previous, ...properties, className: [...classes, className] } };
}

// Группируем готовый Markdown в разделы, не меняя порядок и содержание анализа.
// Используем стандартные узлы MDAST с hName, чтобы сохранялись списки, ссылки и JSON шкал.
export function remarkResultLayout({ sections = false, wrapIntro = false } = {}) {
  return tree => {
    const visit = node => {
      if (node.type === 'list') {
        addClass(node, node.ordered ? 'result-steps' : 'result-points');
        if (node.ordered) node.children.forEach((item, index) => addClass(item, 'result-step', { 'data-step': String((node.start ?? 1) + index) }));
      }
      if (node.type === 'blockquote' && !node.data?.hName) addClass(node, 'result-quote');
      node.children?.forEach(visit);
    };
    visit(tree);
    if (!sections) return;
    let section = null;
    let count = 0;
    const result = [];
    for (const node of tree.children) {
      if (node.type === 'heading' && node.depth <= 2) {
        count += 1;
        const number = String(count).padStart(2, '0');
        addClass(node, 'result-heading', { 'data-section-number': number });
        section = { type: 'blockquote', data: { hName: 'section', hProperties: { className: ['result-section'] } }, children: [node] };
        result.push(section);
      } else if (section) section.children.push(node);
      else if (wrapIntro) {
        section = { type: 'blockquote', data: { hName: 'section', hProperties: { className: ['result-section', 'result-section--intro'] } }, children: [node] };
        result.push(section);
      } else result.push(node);
    }
    for (const item of result) {
      if (item.data?.hName === 'section') {
        const lead = item.children[item.children[0]?.type === 'heading' ? 1 : 0];
        if (lead?.type === 'paragraph') addClass(lead, 'result-lead');
      }
    }
    tree.children = result;
  };
}

function headingText(node) {
  return node.value ?? node.children?.map(headingText).join('') ?? '';
}

// Берём смысловой блок из разобранного Markdown. Цитаты и остальные версии
// остаются в полном тексте. Для старых ответов без абзацев ищем границу фразы.
export function replyPreview(section) {
  const blocks = section.children.filter(node => node.type === 'element');
  const plain = node => headingText(node).replace(/\s+/g, ' ').trim();
  const text = blocks.map(plain).join(' ');
  const limit = 180;
  if (text.length <= limit) return '';
  const first = blocks.find(node => ['p', 'ul', 'ol'].includes(node.tagName));
  if (!first) return '';
  const lead = plain(first.tagName === 'p' ? first : first.children.find(node => node.tagName === 'li') || first);
  let brief = '';
  for (const sentence of splitSentences(lead).slice(0, 3)) {
    const next = brief ? brief + ' ' + sentence : sentence;
    if (next.length > limit) break;
    brief = next;
  }
  if (brief) return brief;
  return lead.slice(0, limit - 1).replace(/\s+\S*$/, '').trimEnd() + '…';
}

// Длинные абзацы старых ответов делим только в простом тексте, вне цитат и списков.
function replyParagraphs(node) {
  if (node.type !== 'paragraph' || node.children.length !== 1 || node.children[0].type !== 'text') return node;
  const text = node.children[0].value;
  if (text.length < 260 || /[\n«»“”"]/.test(text)) return node;
  return proseParagraphs(text).map(value => ({ type: 'paragraph', children: [{ type: 'text', value }] }));
}

function markReplyLabels(node) {
  if (node.type === 'list' || node.type === 'listItem') node.children.forEach(markReplyLabels);
  if (node.type !== 'paragraph') return;
  const [first, next] = node.children;
  if (first?.type === 'strong' && (headingText(first).endsWith(':') || next?.value?.startsWith(':'))) {
    addClass(first, 'reply-label');
  } else if (first?.type === 'text') {
    const label = /^(?:Вероятная|Средняя|Предположительная|Возможная|Наблюдение|Предположение|Шаг \d+):(?=\s|$)/iu.exec(first.value);
    if (!label) return;
    const strong = { type: 'strong', children: [{ type: 'text', value: label[0] }] };
    addClass(strong, 'reply-label');
    first.value = first.value.slice(label[0].length);
    node.children.unshift(strong);
  }
}

function replyBlock(body, heading) {
  const className = heading ? ['reply-block', 'reply-category', 'ui-disclosure'] : ['reply-block', 'reply-intro'];
  return {
    type: 'blockquote',
    data: { hName: heading ? 'details' : 'section', hProperties: { className } },
    children: heading ? [{ ...heading, data: { hName: 'summary' } }, ...body] : body,
  };
}

// В кратких карточках весь текст «Зеркала» раскрывается на месте. В прежнем
// формате последний абзац выносится отдельно. Оба вида сохраняют исходную разметку.
export function remarkDiaryReply({ cards = false, keepMirror = false } = {}) {
  return tree => {
    let intro = [];
    const categories = [];
    let section = { body: intro };
    for (const node of tree.children.flatMap(replyParagraphs)) {
      if (node.type === 'heading') {
        const title = headingText(node).trim().replace(/^\d+[.)]\s*/, '').replace(/:$/, '');
        const mirror = /^зеркало$/iu.test(title);
        if (title && (node.depth <= 2 || mirror || diaryHeadings.includes(title))) {
          section = { title, mirror, heading: node, body: [] };
          categories.push(section);
          continue;
        }
      }
      markReplyLabels(node);
      if (node.type === 'paragraph' && section.title === 'Что проверить после' && headingText(node).trim().endsWith('?')) {
        addClass(node, 'reply-question');
      }
      section.body.push(node);
    }

    const mirror = categories.find(item => item.mirror);
    const leadIndex = mirror ? mirror.body.findLastIndex(node => node.type === 'paragraph') : -1;
    if (!keepMirror && leadIndex >= 0) {
      const [lead] = mirror.body.splice(leadIndex, 1);
      // В старых ответах перед «Зеркалом» иногда есть вводный текст.
      mirror.body.unshift(...intro);
      intro = [lead];
    }

    const lead = intro.find(node => node.type === 'paragraph');
    if (lead) addClass(lead, 'reply-lead');
    if (cards) {
      const parts = categories.filter(section => section.body.length);
      if (intro.length) parts.unshift({ title: '', body: intro });
      tree.children = [{
        type: 'blockquote', data: { hName: 'article' },
        children: parts.map(({ heading, body }) => ({
          type: 'blockquote',
          data: { hName: 'section', hProperties: { 'data-reply-title': heading ? headingText(heading) : '' } },
          children: body,
        })),
      }];
      return;
    }

    const blocks = intro.length ? [replyBlock(intro)] : [];
    for (const { heading, body } of categories) {
      if (!body.length) continue;
      blocks.push(blocks.length ? replyBlock(body, heading) : replyBlock([heading, ...body]));
    }
    tree.children = blocks;
  };
}
