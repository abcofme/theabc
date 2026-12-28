import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { formatLeaves, plural } from '../diary/utils';
import { diaryTopic } from '../tests/diaryTopics';
import { nextTestStep } from '../tests/testProgress';
import { GuidePath, Mascot } from './GuideArt';
import { useGuide } from './context';
import { isDemo } from './mode';

const entries = ['Первая запись', 'Вторая запись', 'Третья запись'];
const prompts = [
  'Опиши один момент дня и свою реакцию. Я сопоставлю их с твоими ответами в тесте.',
  'Вспомни другой случай. Какие мысли пришли в голову? Что тебе захотелось сделать?',
  'Добавь ещё один пример из жизни. Расскажи, как ты отреагировал и чем всё закончилось.',
];

function GuideFrame({ pose, title, children, action, onAction, compact }) {
  const { route } = useGuide();
  return <aside className={`guide-panel${compact ? ' guide-compact' : ''}`} aria-label="Подсказка дневника">
    <div className="guide-row">
      <Mascot key={pose} pose={pose} />
      <div>
        <div className="guide-eyebrow">{isDemo && 'Демо · '}{route.kind === 'done' ? 'Все 7 шагов пройдены' : `Шаг ${route.step} из 7`}</div>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
    {!compact && <GuidePath step={route.step} />}
    {action && <button type="button" className="guide-go" onClick={onAction}>{action} <span aria-hidden="true">→</span></button>}
  </aside>;
}

// Переходы открывают штатные экраны. Начать тест, отправить запись
// или заказать отчёт можно только кнопками самого приложения.
export function GuideStep({ onLeave, analysis, resultId, composing = false }) {
  const guide = useGuide();
  const { profile } = useProfile();
  const { followGuide } = useAppNav();
  if (!guide) return null;
  const { route } = guide;
  const { kind, count, covered, total, remaining } = route;
  const go = () => {
    onLeave?.();
    followGuide();
  };
  if (kind === 'done') return <GuideFrame pose="star" title="Твой отчёт готов" compact
    action="Открыть отчёт" onAction={go}>
    <p>Открой отчёт и заверши обучение, чтобы пользоваться всеми разделами.</p>
  </GuideFrame>;

  if (kind === 'review') {
    if (!analysis) return <GuideFrame pose="mirror" title="Вернёмся к записи" action="Открыть дневник" onAction={go}>
      <p>Посмотри, как связаны твои ответы в тестах и события дня.</p>
    </GuideFrame>;
    if (analysis === 'done') return null; // Подсказка внутри карточки с ответом.
    if (analysis === 'pending') return <GuideFrame pose="mirror" title="Готовлю ответ" compact>
      <p>Запись сохранена. Когда появится ответ, открой «Зеркало».</p>
    </GuideFrame>;
    return <GuideFrame pose="write" title="Запись сохранена" compact action="Продолжить" onAction={() => guide.reviewed(route.lastId)}>
      <p>{analysis === 'ask' ? 'Прочитай ответ выше. В этот раз он без «Зеркала».' : 'Сейчас разбор недоступен. Ты можешь продолжить обучение.'}</p>
    </GuideFrame>;
  }

  const topic = diaryTopic(resultId ?? route.result?.id);
  if (kind === 'entry') {
    if (composing) return <GuideFrame compact pose="write" title={entries[count]}>
      <p>{isDemo ? 'Я подставил запись Анны. Нажми «Спросить у дневника», чтобы увидеть ответ и открыть «Зеркало».' : prompts[count]}</p>
    </GuideFrame>;
    return <GuideFrame pose="write" title={entries[count]} action="Открыть дневник" onAction={go}>
      <p>{isDemo ? 'В дневнике уже есть пример. Поговорим' : resultId ? 'Прочитай результат теста. Давай поговорим' : 'У тебя уже есть результаты тестов. Давай поговорим'} {topic.topic}.</p>
      <p className="guide-question">{topic.question}</p>
    </GuideFrame>;
  }

  if (kind === 'report') return <GuideFrame compact={analysis === 'done'} pose="star" title="Три записи есть!" action="К отчёту «Мои реакции»" onAction={go}>
    <p>Что повторяется в этих историях? Выбери период и собери отчёт в разделе «Я».</p>
  </GuideFrame>;

  const { test, progress } = nextTestStep(currentUser()?.id, route.candidates);
  if (!test) return null;
  const category = profile.categories.find(c => c.tests.some(t => t.id === test.id));
  const first = !covered && !count;
  const next = remaining === 1 ? 'один тест' : `${remaining} ${plural(remaining, ['тест', 'теста', 'тестов'])}`;
  const title = !count ? 'Начнём с теста?' : count === 3 ? 'Вернёмся к тестам' : `Ещё ${next} до записи`;
  return <GuideFrame compact={analysis === 'done'} pose={analysis === 'done' ? 'mirror' : first ? 'book' : 'test'} title={title}
    action={progress ? 'Продолжить тест' : `К тесту · ${category.name.trim()}`} onAction={go}>
    {first ? <>
      <p>{isDemo ? 'Привет! Я дневник Анны. Я подготовил её ответы и записи. Давай пройдём путь от первого теста до отчёта.' : 'Привет! Я твой дневник. Покажу, как связать тесты с событиями твоего дня.'}</p>
      <p className="guide-question">Остальные разделы откроются после обучения.</p>
    </> : <>
      {analysis === 'locked' && <p>Запись сохранена без разбора. К ней можно вернуться после обучения.</p>}
      <p>{analysis === 'done' ? 'Так «Зеркало» связывает запись с тестами.' : `Пройдено категорий — ${covered} из ${total}.`} Дальше пройдём тест {diaryTopic(test.id).topic}.</p>
    </>}
  </GuideFrame>;
}

export function GuideIntro({ resume }) {
  const guide = useGuide();
  if (guide?.route.kind === 'report' && guide.route.bonus) return <div className="guide-tip"><Mascot pose="test" />
    <p>За прохождение этого теста ты получишь листики для отчёта. Потом вернёмся к «Моим реакциям».</p>
  </div>;
  if (guide?.route.kind !== 'tests') return null;
  return <div className="guide-tip"><Mascot pose="test" />
    <p>{isDemo ? 'Выбери готовые ответы Анны, чтобы сразу увидеть результат. Можно и полистать все вопросы самостоятельно.' : resume ? 'Я сохранил твои ответы. Продолжим с того места, где остановились.' : 'Выбирай то, что обычно бывает у тебя. Если прервёшься, к тесту можно вернуться.'}</p>
  </div>;
}

export function GuidePrice({ report = false }) {
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  if (!guide || isPremium) return null;
  const price = report ? profile.prices.report : profile.prices.diary_answer;
  if (isDemo) return <p className="ui-secondary">В демо {report ? 'отчёт' : 'разбор'} стоит {formatLeaves(price)}. Листики тестовые, реальных списаний нет.</p>;
  if (!report && !guide.route.covered) return <p className="ui-secondary">Запись сохранится бесплатно. Для разбора нужен хотя бы один тест.</p>;
  const cost = report ? `Отчёт стоит ${formatLeaves(price)}.` : `Запись бесплатна. Разбор стоит ${formatLeaves(price)}.`;
  return <p className="ui-secondary">{cost} На балансе {formatLeaves(profile.balance)}.
    {!report && profile.balance < price && ' Сейчас сохраню запись без разбора.'}
  </p>;
}

export function GuideReport({ reportId, onLeave }) {
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  const { followGuide } = useAppNav();
  if (!guide) return null;
  if (reportId) return guide.route.reportId === reportId && <GuideFrame pose="star" title={isDemo ? 'Отчёт Анны готов!' : 'Вот твой отчёт!'} compact
    action="Завершить обучение" onAction={() => { guide.finish(); onLeave(); }}>
    <p>{isDemo ? 'Теперь можно исследовать все разделы на данных Анны. При обновлении страницы демо начнётся заново.' : 'Теперь тебе доступны все разделы. Отчёт останется во вкладке «Я».'}</p>
  </GuideFrame>;
  if (guide.route.kind !== 'report') return null;
  const shortage = isPremium ? 0 : profile.prices.report - profile.balance;
  if (shortage > 0) {
    const bonus = guide.route.bonus;
    return <GuideFrame pose="star" title="Листики для отчёта" compact
      action={bonus && `Пройти тест · +${formatLeaves(bonus.amount)}`} onAction={() => followGuide('earn')}>
      <p>Для отчёта нужно ещё {formatLeaves(shortage)}. {bonus ? 'Можно получить листики за новые тесты.' : 'Проверь доступные бонусы в основной версии.'} Я сохраню твой прогресс.</p>
    </GuideFrame>;
  }
  return <GuideFrame pose="star" title="Выбери период" compact>
    <p>Проверь, сколько записей попадёт в отчёт. За всё время я учту и более ранние записи.</p>
  </GuideFrame>;
}
