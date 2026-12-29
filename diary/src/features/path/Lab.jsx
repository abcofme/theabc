import { useState } from 'react';
import { useProfile } from '../../context/profile';
import { themes, subjects } from '../diary/picker';
import { diaryTopic } from '../tests/diaryTopics';
import { plans, trialDays } from '../billing/previewPlans';
import { Say } from './Pause';

const segments = [
  ['Перегрузка', 'После работы всё ещё отвечаю на сообщения. Как переключиться?',
    'Каналы о работе и отдыхе, «Выгорание» Эмили и Амелии Нагоски.',
    'Вечером отложить одно дело. Утром отметить сон и запас сил.', 'Сравнение вечеров и следующих утр. Предложить месяц после первой недели наблюдений.', 'night', 'Попробовать вечером'],
  ['Отношения', 'Сказала «да», хотя хотела отказаться. Как объяснить это близкому?',
    'Разборы переписок и личных границ, «Ненасильственное общение» Маршалла Розенберга.',
    'Выбрать глубину разговора и поделиться одним вопросом.', 'После первой карточки показать, как меняются приоритеты в разных разговорах. Сравнить спрос на месяц и подарок.', 'friends', 'Открыть карточки'],
  ['Выбор дела', 'Хочу сменить работу, но боюсь потерять то, что мне нравится.',
    'Истории смены профессии, каналы о карьере и профессиональных пробах.',
    'Подобрать тест и попробовать одну задачу из новой роли.', 'После первых проб сравнить задачи, которые давали силы. Проверить интерес к трём месяцам.', 'picker', 'Подобрать тест'],
  ['Самопознание', 'Кажется, снова наступаю на те же грабли. Когда это началось?',
    'Каналы с психологическими тестами, дневники с вопросами вроде «6 минут».',
    'Записать один эпизод и отметить, что было важнее всего.', 'Показать совпадения по нескольким ситуациям. Год предлагать после повторного отчёта.', 'values', 'Посмотреть пример отчёта'],
];

function Tabs({ items, value, change }) {
  return <div className="pause-pills">{items.map((label, index) =>
    <button key={label} aria-pressed={value === index} onClick={() => change(index)}>{label}</button>)}</div>;
}

function Audience({ open }) {
  const [index, set] = useState(0);
  const [, thought, reads, start, offer, target, action] = segments[index];
  return <>
    <Say title="С чем приходят в Азбуку"><p>Четыре гипотезы для интервью. Примеры чтения нужно проверить у самих читателей.</p></Say>
    <Tabs items={segments.map(s => s[0])} value={index} change={set} />
    <article className="ui-card pause-card">
      <h3>«{thought}»</h3>
      <p>{reads}</p>
      <strong>Первый результат</strong><p>{start}</p>
      <button className="ui-button ui-button--primary" onClick={() => open(target)}>{action}</button>
      <strong>Когда предложить Premium</strong><p>{offer}</p>
    </article>
    <p className="ui-secondary">Сравниваем каналы по повторной записи через неделю и оплате после показа цены. Интерес к тесту сам по себе не доказывает спрос на подписку.</p>
    <button className="ui-button ui-button--secondary" onClick={() => open('pricing')}>Проверить цену</button>
  </>;
}

const findings = [
  ['Первый экран', 'Предложение выговориться соседствует с выбором теста и вечерним сценарием.',
    'На маленьком экране сначала важен один результат. Проверь, поймёт ли человек за три секунды, что получит после записи.',
    'Доля начавших и завершивших разгрузку за первый визит.', 'home'],
  ['Тесты', 'После пяти уточнений человек получает тест из 20 вопросов. До первой записи получается длинный путь.',
    'Оценочные названия вроде «Фаталист» и «Глубокий кризис» могут звучать как приговор. Вопрос о последнем случае даёт возможность проверить интерпретацию.',
    'Переход от результата к первой сохранённой записи.', 'questions'],
  ['Дневник', 'В ответе уже есть предложение попробовать действие. Ещё один список советов дублировал бы его.',
    'Сохранять выбранный шаг и спрашивать о результате, даже если легче не стало. Отделять слова автора от предположений дневника.',
    'Принятые шаги, по которым человек вернулся с наблюдением.', 'quest'],
  ['Отчёты', 'Огонёк общий, а исходные данные для каждого отчёта разные.',
    'Объяснить, чего не хватает для каждого разбора. В «Моих ценностях» дать сверить вывод с конкретными эпизодами.',
    'Сколько человек открыли следующий отчёт после первого.', 'week'],
  ['Совместимость', 'У друзей могут быть общие тесты и совершенно разная готовность говорить о личном.',
    'Предложить выбрать глубину и передавать только проверенный вопрос. Исходные ответы остаются у автора.',
    'Выбор карточки и повторный разговор на другую тему.', 'friends'],
  ['Подписка', 'В первом визите ещё нечего сравнивать. Ценность динамики проще увидеть после нескольких записей.',
    'Показать историю Ани до оплаты. Сравнить предложение после первого итога с предложением при входе.',
    'Оплаты на регистрацию, возвраты и повторное использование после пробного периода.', 'story'],
];

function Library({ go }) {
  const { profile } = useProfile();
  const [topic, set] = useState(0);
  const [id, pick] = useState(themes[0].ids[0]);
  const test = profile.categories.flatMap(c => c.tests).find(t => t.id === id);
  return <section className="ui-card pause-card">
    <strong>От теста к дневнику</strong>
    <Tabs items={themes.map(t => t.name)} value={topic} change={i => { set(i); pick(themes[i].ids[0]); }} />
    <select aria-label="Тема теста" className="ui-input" value={id} onChange={event => pick(Number(event.target.value))}>
      {themes[topic].ids.map(n => <option value={n} key={n}>{subjects[n][0]}</option>)}
    </select>
    <p className="ui-secondary">{test?.name}</p>
    {id === 9 && <p>Проверь, что дневник различает удовлетворённость жизнью и самооценку. В инструкциях к портрету и дневнику эти понятия трактуются по-разному.</p>}
    {id === 27 && <p>Проверь ключ подсчёта. Ответы об огорчении из-за неудачи увеличивают тот же показатель, что и ответы об инициативе.</p>}
    <p>{subjects[id][1]}?</p>
    <div className="pause-note">«{diaryTopic(id).question}»</div>
    <button className="ui-button ui-button--secondary" disabled={!test}
      onClick={() => go({ tab: 'tests', testId: id, resume: true })}>Открыть тест</button>
  </section>;
}

function Review({ open, go }) {
  const [index, set] = useState(0);
  const [, observation, recommendation, metric, target] = findings[index];
  return <>
    <Say title="Разбор с помощью ИИ"><p>Снимок воронки. Разобраны 20 тестов, 400 вопросов, 440 диапазонов результатов, инструкции для ответов и экраны макета.</p></Say>
    <Tabs items={findings.map(s => s[0])} value={index} change={set} />
    <article className="ui-card pause-card">
      <h3>{observation}</h3>
      <p>{recommendation}</p>
      <strong>Что измерить</strong><p>{metric}</p>
      <button className="ui-button ui-button--primary" onClick={() => open(target)}>Открыть в Азбуке</button>
    </article>
    <Library go={go} />
    <p className="ui-muted">Выводы подготовлены заранее. Для этого обзора записи пользователей никуда не отправляются.</p>
    <button className="ui-button ui-button--secondary" onClick={() => open('audience')}>Для кого это важно</button>
  </>;
}

const sources = [
  ['The Insight System', 'тест, ценности и отчёт пары', 'insightsystem.ai/'],
  ['Liven', 'упражнения с учётом ответов', 'theliven.com/'],
  ['Breeze', 'тест и индивидуальный план', 'breeze-wellbeing.com/'],
  ['Rosebud', 'связь с прошлыми записями и итоги недели', 'www.rosebud.app/'],
  ['Mindsera', 'поиск повторений в записях', 'mindsera.com/'],
  ['Calm', 'вечерний ритуал и наблюдения за сном', 'www.calm.com/sleep'],
  ['Headspace', 'короткие практики перед сном', 'www.headspace.com/sleep'],
  ['MindDoc', 'наблюдения и обратная связь', 'minddoc.com/us/en/'],
  ['Wysa', 'диалог и упражнения', 'www.wysa.com/'],
  ['Woebot', 'исторический пример диалога', 'woebothealth.com/'],
  ['MindDay', 'программы для самостоятельной практики', 'www.mindday.com/en'],
  ['Tapouts', 'групповые занятия', 'www.tapouts.com/'],
  ['PSY', 'дневник мыслей', 'www.rustore.ru/catalog/app/ru.harlion.psy'],
  ['Чисто Клиент', 'связь со специалистом', 'www.rustore.ru/catalog/app/com.juryzh.bookingcabclient'],
];

function Pricing({ open }) {
  const [index, select] = useState(0);
  const [input, set] = useState(['10000', '100', '5', '100']);
  const plan = plans[index];
  const [spend, visitors, conversion, cost] = input.map(Number);
  const ok = input.every(n => n !== '' && Number(n) >= 0 && Number(n) <= 1e8)
    && visitors > 0 && Number.isInteger(visitors) && conversion <= 100;
  const perSale = plan.price - cost * plan.months;
  const buyers = visitors * conversion / 100;
  const threshold = perSale > 0 ? Math.ceil(spend / perSale) : null;
  const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
  return <>
    <Say title={trialDays + ' день без карты'}><p>Гипотеза для проверки. За три недели можно увидеть первый итог и сравнить его со следующим.</p></Say>
    <button className="ui-button ui-button--primary" onClick={() => open('billing')}>Примерить Premium</button>
    <section className="ui-card pause-card">
      <h3>Окупится ли первый платёж?</h3>
      <Tabs items={plans.map(p => p.title)} value={index} change={select} />
      <strong>{rub(plan.price)} за период · {rub(plan.price / plan.months)} в месяц</strong>
      {['Разовые затраты на привлечение и пробный доступ, ₽', 'Сколько человек увидят цену', 'Сколько из них оплатят, %', 'Расходы на подписчика за месяц, ₽'].map((label, i) =>
        <label key={label}>{label}<input type="number" inputMode={i === 2 ? 'decimal' : 'numeric'}
          className="ui-input" min="0" max={i === 2 ? 100 : 1e8} step={i === 2 ? 0.1 : 1} value={input[i]}
          onChange={e => set(input.map((n, j) => i === j ? e.target.value : n))} /></label>)}
      <div role="status" className="pause-note">{ok ? <>
        <strong>Итог · {rub(buyers * perSale - spend)}</strong>
        <p>Ожидаемое число оплат · {buyers.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}</p>
        <p>{threshold === null ? 'Затраты на обслуживание поглощают всю цену.' :
          'Для окупаемости нужно оплат · ' + threshold + (threshold > visitors ? '. Столько показов пока нет.' : ' из ' + visitors)}</p>
      </> : 'Проверь числа. Нужен хотя бы один показ и процент от 0 до 100.'}</div>
      <p className="ui-muted">Условный пример без продлений, налогов, комиссии и возвратов. Расходы учитываются сразу за весь срок.</p>
    </section>
    <details className="pause-method ui-card pause-card">
      <summary>{sources.length} ориентиров для сравнения</summary>
      <p>Сравниваем повод начать и вернуться. Для Азбуки предлагаем оставить первое наблюдение бесплатным, а по подписке показывать изменения со временем.</p>
      {sources.map(([name, idea, url]) => <a key={name} href={'https://' + url} target="_blank" rel="noreferrer">{name} · {idea}</a>)}
    </details>
  </>;
}

export default function Lab(props) {
  if (props.page === 'audience') return <Audience {...props} />;
  return props.page === 'pricing' ? <Pricing {...props} /> : <Review {...props} />;
}
