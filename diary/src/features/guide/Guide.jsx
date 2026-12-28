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
  'Вспомни ещё один момент дня. Какой была твоя реакция и чем всё закончилось?',
];

const trainingPrompts = [
  'Опиши, что случилось и какой была твоя реакция. Хватит пары фраз. Потом нажми «Спросить у дневника».',
  'Вспомни другой случай. Что хотелось сделать в тот момент? Как всё вышло на деле?',
  'Это последняя запись перед отчётом. Расскажи, с чего всё началось и что помогло тебе принять решение.',
];

function GuideFrame({ pose, title, children, action, onAction, compact }) {
  const { route } = useGuide();
  return <aside className={`guide-panel${compact ? ' guide-compact' : ''}`} aria-label="Подсказка дневника">
    <div className="guide-row">
      <Mascot key={pose} pose={pose} />
      <div>
        <div className="guide-eyebrow">{isDemo && 'Обучение · '}{route.kind === 'done' ? 'Все 7 шагов пройдены' : `Шаг ${route.step} из 7`}</div>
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
      <p>{isDemo ? trainingPrompts[count] : prompts[count]}</p>
    </GuideFrame>;
    return <GuideFrame pose="write" title={entries[count]} action="Открыть дневник" onAction={go}>
      <p>{isDemo ? 'Теперь вспомни, как было у тебя.' : `${resultId ? 'Прочитай результат теста.' : 'У тебя уже есть результаты тестов.'} Давай поговорим ${topic.topic}.`}</p>
      <p className="guide-question">{route.result?.guidePrompt ?? topic.question}</p>
    </GuideFrame>;
  }

  if (kind === 'report') return <GuideFrame compact={analysis === 'done'} pose="star" title="Три записи есть!" action="К отчёту «Мои реакции»" onAction={go}>
    <p>Соберём всё вместе? Выбери период для отчёта «Мои реакции» в разделе «Я».</p>
  </GuideFrame>;

  const { test, progress } = nextTestStep(currentUser()?.id, route.candidates);
  if (!test) return null;
  const category = profile.categories.find(c => c.tests.some(t => t.id === test.id));
  const first = !covered && !count;
  const next = remaining === 1 ? 'один тест' : `${remaining} ${plural(remaining, ['тест', 'теста', 'тестов'])}`;
  const feedback = isDemo ? 'Твоя отметка войдёт в отчёт.' : 'Так «Зеркало» связывает запись с тестами.';
  const title = !count ? 'Начнём с теста?' : count === 3 ? 'Вернёмся к тестам' : `Ещё ${next} до записи`;
  return <GuideFrame compact={analysis === 'done'} pose={analysis === 'done' ? 'mirror' : first ? 'book' : 'test'} title={title}
    action={progress ? 'Продолжить тест' : `К тесту · ${category.name.trim()}`} onAction={go}>
    {first ? <>
      <p>Привет! Я твой дневник. Давай поговорим {diaryTopic(test.id).topic}. Я помогу связать твои ответы в тестах с событиями дня.</p>
      <p className="guide-question">Остальные разделы откроются после обучения.</p>
    </> : <>
      {analysis === 'locked' && <p>Запись сохранена без разбора. К ней можно вернуться после обучения.</p>}
      <p>{analysis === 'done' ? feedback : `Пройдено категорий — ${covered} из ${total}.`} Дальше пройдём тест {diaryTopic(test.id).topic}.</p>
    </>}
  </GuideFrame>;
}

export function GuideIntro({ resume, quick }) {
  const guide = useGuide();
  if (guide?.route.kind === 'report' && guide.route.bonus) return <div className="guide-tip"><Mascot pose="test" />
    <p>За прохождение этого теста ты получишь листики для отчёта. Потом вернёмся к «Моим реакциям».</p>
  </div>;
  if (guide?.route.kind !== 'tests') return null;
  return <div className="guide-tip"><Mascot pose="test" />
    <p>{quick ? 'Для знакомства хватит одного вопроса. Выбери «Да» или «Нет» — как обычно бывает у тебя.' : resume ? 'Я сохранил твои ответы. Продолжим с того места, где остановились.' : 'Выбирай то, что обычно бывает у тебя. Если прервёшься, к тесту можно вернуться.'}</p>
  </div>;
}

export function GuidePrice({ report = false }) {
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  if (!guide || isPremium) return null;
  const price = report ? profile.prices.report : profile.prices.diary_answer;
  if (isDemo) return <p className="ui-secondary">Всё останется в этой вкладке до обновления страницы. С личного баланса ничего не спишется.</p>;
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
  if (reportId) return guide.route.reportId === reportId && <GuideFrame pose="star" title="Вот твой отчёт!" compact
    action="Завершить обучение" onAction={() => { guide.finish(); onLeave(); }}>
    <p>{isDemo ? 'Теперь можно открыть любой раздел. Если обновить страницу, обучение начнётся заново.' : 'Теперь тебе доступны все разделы. Отчёт останется во вкладке «Я».'}</p>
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
