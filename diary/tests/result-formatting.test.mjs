import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatResultText, remarkTestProse, remarkResultLabels, remarkResultLayout, remarkDiaryReply, replyPreview } from '../src/components/resultFormatting.js';

const render = content => renderToStaticMarkup(createElement(ReactMarkdown, {
  remarkPlugins: [remarkGfm, [remarkResultLabels, { blocks: true }], [remarkResultLayout, { sections: true }]],
}, formatResultText(content)));

test('Разделы, пояснения и цитаты сохраняют исходный текст и вложенную разметку', () => {
  const html = render('## Главный паттерн\n\n**Главная мысль** и детали.\n\n**Наблюдение:** Текст с [ссылкой](https://example.com).\n\n> Дословная цитата\n\n## На что опереться\n\nВторой раздел.');
  assert.equal((html.match(/<section /g) || []).length, 2);
  assert.match(html, /data-section-number="01"/);
  assert.match(html, /data-section-number="02"/);
  assert.match(html, /class="result-lead"><strong>Главная мысль<\/strong> и детали\./);
  assert.match(html, /<aside class="result-detail">\s*<h3>Наблюдение:<\/h3>\s*<p>Текст с <a href="https:\/\/example.com">ссылкой<\/a>\.<\/p>\s*<\/aside>/);
  assert.match(html, /<blockquote class="result-quote">\s*<p>Дословная цитата<\/p>/);
  assert.match(html, /Второй раздел\./);
});

test('Нумерация действий учитывает начальный номер и вложенные списки', () => {
  const html = render('## Следующие шаги\n\n3. Первый шаг\n4. Второй шаг\n   - Подробность\n   - Еще подробность');
  assert.match(html, /<ol start="3" class="result-steps">/);
  assert.match(html, /data-step="3"/);
  assert.match(html, /data-step="4"/);
  assert.match(html, /<ul class="result-points">/);
  assert.match(html, /Подробность/);
  assert.match(html, /Еще подробность/);
});

test('Таблицы и чеклисты отображаются, JSON шкал остается неприкосновенным', () => {
  const json = '[{"left":"А","right":"Б","leftValue":0,"rightValue":100,"description":"Зеркало"}]';
  const html = render(`## Сравнение\n\n| Ситуация | Реакция |\n| --- | --- |\n| Раньше | Согласие |\n| Сейчас | Пауза |\n\n- [x] Выполнено\n- [ ] В планах\n\n## Черты\n\n\`\`\`json\n${json}\n\`\`\``);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Ситуация<\/th>/);
  assert.match(html, /<td>Пауза<\/td>/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /checked=""/);
  assert.match(html, /class="language-json"/);
  assert.match(html, /&quot;leftValue&quot;:0,&quot;rightValue&quot;:100/);
  assert.equal((html.match(/data-section-number=/g) || []).length, 2);
});

test('Старые пронумерованные разделы отчета и подписи портрета становятся структурой, обычные шаги сохраняются', () => {
  const formatted = formatResultText('1. **Главный паттерн:** Ты берешь лишние задачи.\n\n2. **Краткий вывод**: Тебе помогает пауза.\n\nРеакция на стресс — Ты обдумываешь решение.\n\n1) Сделать паузу\n2) Ответить');
  assert.match(formatted, /## Главный паттерн\n\nТы берешь лишние задачи\./);
  assert.match(formatted, /## Краткий вывод\n\nТебе помогает пауза\./);
  assert.match(formatted, /\*\*Реакция на стресс:\*\* Ты обдумываешь решение\./);
  assert.match(formatted, /1\. Сделать паузу\n2\. Ответить/);
});

const renderTest = content => renderToStaticMarkup(createElement(ReactMarkdown, {
  remarkPlugins: [remarkGfm, remarkTestProse, [remarkResultLabels, { blocks: true }], [remarkResultLayout, { sections: true, wrapIntro: true }]],
}, formatResultText(content, [], { testResult: true })));

test('Шкалы Стреляу и типы Белова получают такие же разделы, как отчеты', () => {
  const html = renderTest('Ваша Формула темперамента = 40% Холерик + 60% Сангвиник\n\n• Холерик. Отличается повышенной возбудимостью.\n• Сангвиник. Быстро приспосабливается к новым условиям.\n\n• Уровень процессов возбуждения\nСильная ответная реакция на возбуждение.');
  assert.equal((html.match(/<section /g) || []).length, 4);
  assert.match(html, /class="result-section result-section--intro"/);
  assert.match(html, /Ваша Формула темперамента = 40% Холерик \+ 60% Сангвиник/);
  assert.match(html, /<h2[^>]*>Холерик<\/h2>/);
  assert.match(html, /<h2[^>]*>Сангвиник<\/h2>/);
  assert.match(html, /<h2[^>]*>Уровень процессов возбуждения<\/h2>/);
  assert.match(html, /class="result-lead">Сильная ответная реакция на возбуждение\./);
  assert.doesNotMatch(html, /<ul/);
});

test('Профориентация и акцентуации выделяют известный тип, сохраняя описание', () => {
  const html = renderTest('• Знаковые системы. Работа с текстами, документами и базами данных.\n\nЭмотивный тип. Характерны эмоциональность и чувствительность.');
  assert.equal((html.match(/<section /g) || []).length, 2);
  assert.match(html, />Знаковые системы<\/h2>/);
  assert.match(html, /Работа с текстами, документами и базами данных\./);
  assert.match(html, />Эмотивный тип<\/h2>/);
  assert.match(html, /Характерны эмоциональность и чувствительность\./);
});

test('Обычный результат без заголовков получает оформление документа без придуманного текста', () => {
  const text = 'Ты предпочитаешь спокойно обдумывать решения.\n\nТебе помогает время на отдых.';
  const html = renderTest(text);
  assert.equal((html.match(/<section /g) || []).length, 1);
  assert.match(html, /class="result-lead">Ты предпочитаешь спокойно обдумывать решения\./);
  assert.match(html, /<p>Тебе помогает время на отдых\.<\/p>/);
  assert.doesNotMatch(html, /<h[1-6]/);
  assert.equal(formatResultText(text, [], { testResult: true }), text);
  assert.equal((render(text).match(/<section /g) || []).length, 0);
});

test('Распознавание тестов не затрагивает обычные списки и блоки кода', () => {
  const text = '- Пример. Это обычный пункт.\n\n```text\n• Холерик. Исходный пример.\n```';
  const formatted = formatResultText(text, [], { testResult: true });
  assert.equal(formatted, text);
  assert.doesNotMatch(formatResultText('• Холерик. Описание.'), /##/);
});

test('Результат ОСТ со скриншота получает заголовок, смысловые абзацы и выделенный вывод', () => {
  const text = readFileSync(new URL('./fixtures/rusalov-result.txt', import.meta.url), 'utf8');
  const html = renderTest(text);
  assert.match(html, /<h2[^>]*>Высокая предметная \+ низкая социальная активность<\/h2>/);
  assert.doesNotMatch(html, /result-section--intro/);
  assert.match(html, /<p class="result-lead">Вы выносливы[^<]+усидчивости\.<\/p>/);
  assert.match(html, /<p>Однако социальные контакты[^<]+самостоятельную работу\.<\/p>/);
  assert.match(html, /<p><strong>Вам подходят профессии<\/strong>,[^<]+взаимодействовать с людьми\.<\/p>/);
  assert.match(html, /<aside class="result-detail">\s*<h3>Ваша главная профессиональная черта<\/h3>\s*<p>надёжность и способность долго держать концентрацию\.<\/p>/);
  assert.equal((html.match(/<section /g) || []).length, 1);
});

test('Отдельные заголовки произвольных результатов распознаются без списка названий тестов', () => {
  const html = renderTest('Умеренно выраженная самостоятельность\nТы принимаешь решения после обсуждения с близкими.\n\nРекомендации для повседневной жизни:\nОставляй время на обдумывание решения.');
  assert.match(html, />Умеренно выраженная самостоятельность<\/h2>/);
  assert.match(html, />Рекомендации для повседневной жизни<\/h2>/);
  assert.equal((html.match(/<section /g) || []).length, 2);
});

test('Длинное описание разбивается без потери предложений, чисел и сокращений', () => {
  const text = 'Ты предпочитаешь работать спокойно и последовательно, внимательно проверять детали и оставлять время на завершение каждой задачи. В среднем на проверку уходит 3.5 минуты, т. е. достаточно короткой паузы. Однако изменения планов могут отвлекать, поэтому заранее обозначай свои приоритеты и обсуждай сроки с коллегами. Врач И. П. Павлов изучал нервные процессы; его имя в тексте должно сохраниться.';
  const html = renderTest(text);
  assert.ok((html.match(/<p[ >]/g) || []).length >= 3);
  assert.equal(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), text);
  assert.doesNotMatch(html, /<h[1-6]/);
});

test('Разметка, таблицы, ссылки и JSON шкал сохраняются в результатах тестов', () => {
  const text = '## Показатели\n\nПодробности в [описании](https://example.com/test).\n\n| Шкала | Балл |\n| --- | --- |\n| Активность | 12 |\n\n```json\n{"title":"Высокая предметная активность","value":3.5}\n```\n\n- Проверить данные.\n- Отдохнуть.';
  const html = renderTest(text);
  assert.match(html, /<a href="https:\/\/example.com\/test">описании<\/a>/);
  assert.match(html, /<td>12<\/td>/);
  assert.match(html, /&quot;value&quot;:3.5/);
  assert.match(html, /<ul class="result-points">/);
  assert.match(html, /Проверить данные\./);
  assert.equal((html.match(/<section /g) || []).length, 1);
});

test('Название результата через двоеточие становится заголовком без списка типов', () => {
  const html = renderTest('Исследователь-аналитик (Первая и Вторая шкалы): Ты внимательно изучаешь задачу и сравниваешь несколько решений.\n\nВам нужна самостоятельность, спокойная обстановка и время на проверку деталей.');
  assert.match(html, /<h2[^>]*>Исследователь-аналитик \(Первая и Вторая шкалы\)<\/h2>/);
  assert.match(html, /<p class="result-lead">Ты внимательно изучаешь задачу и сравниваешь несколько решений\.<\/p>/);
  assert.match(html, /<strong>Вам нужна самостоятельность<\/strong>/);
  assert.doesNotMatch(html, /result-section--intro/);
});

test('Общее название Результат не скрывает название типа после двоеточия', () => {
  const formatted = formatResultText('Результат: Неизвестный заранее профиль: Подробное описание результата.', ['Результат'], { testResult: true });
  assert.match(formatted.trim(), /^## Неизвестный заранее профиль\n\nПодробное описание результата\./);
});

test('Двоеточия в списках, ссылках, коде и внутри скобок не создают ложные заголовки', () => {
  for (const text of [
    '- Пример: проверь данные.',
    '1. Пример: проверь данные.',
    'https://example.com/result',
    '```text\nПример: проверь данные.\n```',
    'Профиль (шкала: А): описание.',
  ]) {
    assert.doesNotMatch(formatResultText(text, [], { testResult: true }), /##/);
  }
});

const renderReply = content => renderToStaticMarkup(createElement(ReactMarkdown, {
  remarkPlugins: [remarkGfm, remarkDiaryReply],
}, formatResultText(content, [], { reply: true })));

function cardsOf(content, keepMirror = true) {
  const cards = [];
  renderToStaticMarkup(createElement(ReactMarkdown, {
    remarkPlugins: [remarkGfm, [remarkDiaryReply, { cards: true, keepMirror }]],
    components: { section: ({ node, children }) => {
      cards.push({ preview: replyPreview(node), full: renderToStaticMarkup(createElement('section', null, children)) });
      return null;
    } },
  }, formatResultText(content, [], { reply: true })));
  return cards;
}

test('Краткие карточки оставляют весь текст «Зеркала» в первой части, а шаг и вопрос видны сразу', () => {
  const source = [
    '## Зеркало', '**Ты переживаешь из-за сроков.** Отказать было трудно.',
    '> Боюсь подвести команду.', 'Это похоже на ситуацию, в которой важно сохранить возможность самому решать, как организовать работу.',
    'Подготовка к урокам по-прежнему радует тебя.',
    '## Мои предположения', 'Возможно, тебе важна поддержка.',
    '- **Вероятная:** могло не хватить времени на разговор.\n- **Возможная:** ты хотел сохранить доверие команды и решил не спорить, хотя на этот проект почти не осталось времени.',
    '## Что можно дополнить', 'Что тебе помогло бы?',
    '## Могу предложить попробовать', '**Запиши один вопрос о сроках.**',
    '## Что проверить после', '*Стало понятнее, с чего начать?*',
  ].join('\n\n');
  const cards = cardsOf(source);
  assert.equal(cards.length, 5);
  assert.equal(cardsOf(source, false).length, 6);
  assert.equal(cards[0].preview, 'Ты переживаешь из-за сроков. Отказать было трудно.');
  assert.match(cards[0].full, /<blockquote>[\s\S]*Боюсь подвести команду[\s\S]*Подготовка к урокам/);
  assert.equal(cards[1].preview, 'Возможно, тебе важна поддержка.');
  assert.match(cards[1].full, /<li><strong class="reply-label">Вероятная:/);
  assert.deepEqual(cards.slice(2).map(card => card.preview), ['', '', '']);
  assert.match(cards[3].full, /<strong>Запиши один вопрос/);
  assert.match(cards[4].full, /reply-question/);
});

test('В старом ответе берём цельные предложения или первый пункт без потери исходного текста', () => {
  const long = 'Ты можешь дать себе время подумать, чтобы решить, когда обсудить вопрос с руководителем.';
  const [plain] = cardsOf('**Зеркало**\n\n' + [long, long, long, long].join(' '));
  assert.equal(plain.preview, long + ' ' + long);
  assert.equal(plain.full.split(long).length, 5);
  const [list] = cardsOf('Мои предположения\n\n- **Вероятная:** нужна пауза.\n- ' + long.repeat(3));
  assert.equal(list.preview, 'Вероятная: нужна пауза.');
  assert.match(list.full, /<ul>/);
  const [single] = cardsOf('Сейчас ' + 'очень '.repeat(60) + 'сложно.');
  assert.ok(single.preview.length <= 200 && single.preview.endsWith('…'));
  assert.match(single.full, /сложно\./);
  assert.equal(cardsOf('Нужно время.\n\nСделай паузу.')[0].preview, '');
});

test('Виден только последний абзац «Зеркала», предыдущий и четыре категории свёрнуты отдельно', () => {
  const html = renderReply('## Зеркало\n\nПервая мысль.\n\nВторая мысль.\n\n## Мои предположения\n\n- **Вероятная:** нужна пауза.\n- **Вторая:** усталость.\n\n## Что можно дополнить\n\nПодробнее.\n\n## Могу предложить попробовать\n\n1. Шаг.\n\n## Что проверить после\n\nВопрос?');
  assert.match(html, /^<section class="reply-block reply-intro">\s*<p class="reply-lead">Вторая мысль\.<\/p>\s*<\/section>/);
  assert.match(html, /<summary>Зеркало<\/summary>\s*<p>Первая мысль\.<\/p>\s*<\/details>/);
  assert.equal((html.match(/Вторая мысль/g) || []).length, 1);
  assert.equal((html.match(/<\/(?:section|details)>\s*<details class="reply-block reply-category ui-disclosure">/g) || []).length, 5);
  assert.equal((html.match(/<details /g) || []).length, 5);
  assert.match(html, /<summary>Мои предположения<\/summary>\s*<ul>\s*<li><strong class="reply-label">Вероятная:<\/strong> нужна пауза\./);
  assert.match(html, /<summary>Что проверить после<\/summary>\s*<p class="reply-question">Вопрос\?<\/p>/);
  assert.doesNotMatch(html, /result-(detail|points|section|steps)|<aside|<details[^>]*open/);
});

test('Выделенный абзац виден целиком, без пустой свёртки, если уточнений нет', () => {
  const html = renderReply('## Зеркало\n\n**Нагрузка растёт. Сил остаётся меньше.**\n\n## Мои предположения\n\nНужна пауза.');
  assert.match(html, /<p class="reply-lead"><strong>Нагрузка растёт\. Сил остаётся меньше\.<\/strong><\/p>\s*<\/section>/);
  assert.deepEqual(html.match(/<summary>.*?<\/summary>/g), ['<summary>Мои предположения</summary>']);
  assert.doesNotMatch(renderReply('Зеркало: Одна мысль.'), /details/);
});

test('Перед списком берётся последний абзац, остальное «Зеркало» сохраняет исходный порядок', () => {
  const html = renderReply('**Зеркало**\n\nНаблюдение.\n\nУточнение.\n\n**Вывод.**\n\n### Пример\n\n- Пункт.');
  assert.match(html, /<p class="reply-lead"><strong>Вывод\.<\/strong><\/p>\s*<\/section>/);
  assert.match(html, /<\/section>\s*<details [^>]+>\s*<summary>Зеркало<\/summary>\s*<p>Наблюдение\.<\/p>\s*<p>Уточнение\.<\/p>\s*<h3>Пример<\/h3>\s*<ul>\s*<li>Пункт\.<\/li>\s*<\/ul>\s*<\/details>$/);
});

test('В ответе выделяются главная мысль, подписи и вопрос, сохраняется разметка цитат и действий', () => {
  const html = renderReply([
    '## Зеркало', 'Тебе важно **договорить**.', '> Наблюдение: *стало тише*.',
    '## Мои предположения', '- Вероятная: нужна **пауза**.\n- **Средняя**: важен [ответ](https://example.com).',
    '## Могу предложить попробовать', '1. **Остановиться**.\n2. Спросить.',
    '## Что проверить после', '*Как прошёл разговор?*', 'Можно дополнить запись.',
  ].join('\n\n'));
  assert.match(html, /<p class="reply-lead">Тебе важно <strong>договорить<\/strong>\.<\/p>/);
  assert.match(html, /<summary>Зеркало<\/summary>\s*<blockquote>\s*<p>Наблюдение: <em>стало тише<\/em>\.<\/p>/);
  assert.match(html, /<strong class="reply-label">Вероятная:<\/strong> нужна <strong>пауза<\/strong>/);
  assert.match(html, /<strong class="reply-label">Средняя<\/strong>: важен <a href="https:\/\/example.com">ответ<\/a>/);
  assert.match(html, /<ol>\s*<li><strong>Остановиться<\/strong>\.<\/li>\s*<li>Спросить\.<\/li>/);
  assert.match(html, /<p class="reply-question"><em>Как прошёл разговор\?<\/em><\/p>\s*<p>Можно дополнить запись\.<\/p>/);
});

test('Длинный старый ответ читается по абзацам без потери текста и изменений внутри кода', () => {
  const text = 'В начале встречи тебе хотелось спокойно поделиться своей идеей с коллегами. Когда разговор перешёл на другую тему, стало обидно и захотелось замолчать. При этом мысль о разговоре осталась с тобой до самого вечера. Тебе всё ещё хочется поделиться тем, что не получилось сказать.';
  const html = renderReply('Зеркало\n\n' + text);
  assert.ok((html.match(/<p[ >]/g) || []).length > 1);
  const paragraphs = Array.from(html.matchAll(/<p[^>]*>(.*?)<\/p>/g), match => match[1]);
  assert.equal(paragraphs[0], 'Тебе всё ещё хочется поделиться тем, что не получилось сказать.');
  assert.equal([...paragraphs.slice(1), paragraphs[0]].join(' '), text);
  assert.match(renderReply('Зеркало\n\n~~~\nВероятная: ' + text + '\n~~~'), /<pre><code>Вероятная: /);
  assert.doesNotMatch(renderReply('Зеркало\n\n«' + text + '»'), /<\/p>\s*<p/);
});

test('Старые ответы распознаются, подзаголовки остаются внутри категорий, простой текст открыт', () => {
  const html = renderReply('Вступление.\n\nЗеркало\n\nМысль.\n\n**Мои предположения**\n\n### Вариант\n\n**Вероятная:**\n\nОтвет.');
  assert.equal((html.match(/<details /g) || []).length, 2);
  assert.match(html, /<p class="reply-lead">Мысль\.<\/p>\s*<\/section>/);
  assert.match(html, /<summary>Зеркало<\/summary>\s*<p>Вступление\.<\/p>/);
  assert.match(html, /<summary>Мои предположения<\/summary>\s*<h3>Вариант<\/h3>/);
  assert.match(renderReply('### Зеркало\n\nМысль.\n\n### Мои предположения\n\nОтвет.'), /<summary>Мои предположения<\/summary>/);
  assert.doesNotMatch(renderReply('Вопрос?\n\nЕщё один абзац.'), /details/);
});
