import { useAppNav } from '../../navigation/appNav';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { currentUser } from '../../utils/platform';
import { formatLeaves, plural } from '../diary/utils';
import { diaryTopic } from '../tests/diaryTopics';
import { nextTestStep } from '../tests/testProgress';
import { GuidePath, Mascot } from './GuideArt';
import { useGuide } from './context';
import { demoStep, demoLink } from './mode';

const entries = ['Первая запись', 'Вторая запись', 'Третья запись'];
const prompts = [
  'Опиши один момент дня и свою реакцию. Я сопоставлю их с твоими ответами в тесте.',
  'Вспомни другой случай. Какие мысли пришли в голову? Что тебе захотелось сделать?',
  'Добавь ещё один пример из жизни. Расскажи, как ты отреагировал и чем всё закончилось.',
];

function GuideFrame({ pose, title, children, action, onAction, alternative, onAlternative, compact, step }) {
  const { route, collapsed, setCollapsed } = useGuide();
  const current = step ?? route.step;
  if (collapsed) return <button type="button" className="guide-return" onClick={() => setCollapsed(false)}>
    <Mascot pose={pose} /> Вернуть подсказки · {current} из 7
  </button>;
  return <aside className={`guide-panel${compact ? ' guide-compact' : ''}`} aria-label="Подсказка дневника">
    <button type="button" className="guide-collapse" aria-label="Свернуть подсказки" onClick={() => setCollapsed(true)}>−</button>
    <div className="guide-row">
      <Mascot key={pose} pose={pose} />
      <div>
        <div className="guide-eyebrow">{demoStep > 0 && 'Демо · '}{route.kind === 'done' ? 'Все 7 шагов пройдены' : `Шаг ${current} из 7`}</div>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
    {!compact && <GuidePath step={current} onChoose={demoStep ? n => window.location.assign(demoLink(n)) : undefined} />}
    {action && <button type="button" className="guide-go" onClick={onAction}>{action} <span aria-hidden="true">→</span></button>}
    {alternative && <button type="button" className="guide-alternative" onClick={onAlternative}>{alternative}</button>}
    {demoStep > 0 && (!compact || current === 7) && <div className="guide-shortcuts">
      {current === 1 ? <a href={demoLink(3)}>К «Зеркалу»</a> : <a href={demoLink(1)}>Сначала</a>}
      {current === 7 ? <a href="?guide=personal">На своих данных</a> : <a href={demoLink(7)}>Сразу к отчёту</a>}
    </div>}
  </aside>;
}

// Переходы открывают штатные экраны. Начать тест, отправить запись
// или заказать отчёт можно только кнопками самого приложения.
export function GuideStep({ onLeave, analysis, resultId, composing = false }) {
  const guide = useGuide();
  const { profile } = useProfile();
  const { navigate } = useAppNav();
  const { today } = useTheme();
  if (!guide) return null;
  const { route } = guide;
  const { kind, count, covered, total, remaining, canSkip } = route;
  const go = target => {
    onLeave?.();
    navigate({ ...target, guide: true });
  };
  if (kind === 'done') return <GuideFrame pose="star" title="Твой отчёт готов" compact
    action="Открыть отчёт" onAction={() => go({ tab: 'profile', section: 'reports', report: route.reportId })}
    alternative={demoStep ? null : 'Пройти знакомство заново'} onAlternative={guide.restart}>
    <p>{demoStep ? 'В разделе «Я» можно открыть другие отчёты по записям Анны.' : 'Все записи и результаты остались в профиле. Вернуться к отчёту можно во вкладке «Я».'}</p>
  </GuideFrame>;

  const topic = diaryTopic(resultId ?? route.result?.id);
  const write = () => go({ tab: 'diary', question: topic.question, date: today });
  if (kind === 'entry' || (canSkip && (composing || (resultId && !count)))) {
    if (composing) return <GuideFrame compact pose="write" step={2 * count + 2} title={entries[count]}>
      <p>{demoStep ? 'Я подставил запись Анны. Нажми «Спросить у дневника», чтобы увидеть пример ответа и открыть «Зеркало».' : prompts[count]}</p>
    </GuideFrame>;
    return <GuideFrame pose="write" step={2 * count + 2} title={entries[count]} action="Открыть дневник" onAction={write}>
      <p>{demoStep ? 'В дневнике уже есть пример. Поговорим' : resultId ? 'Прочитай результат теста. Давай поговорим' : 'У тебя уже есть результаты тестов. Давай поговорим'} {topic.topic}.</p>
      <p className="guide-question">{topic.question}</p>
    </GuideFrame>;
  }

  const response = {
    pending: 'Запись сохранена. Я готовлю ответ. Когда он появится, полистай карточки до «Зеркала».',
    done: demoStep ? 'В «Зеркале» я сопоставляю запись Анны с её ответами в тестах.' : 'Полистай мой ответ выше. Что похоже на тебя, а с чем хочется поспорить?',
    locked: 'Запись сохранена. Для ответа с «Зеркалом» нужны листики. К записи можно вернуться позже.',
    idle: 'Запись сохранена. Чтобы увидеть разбор, нажми «Получить ответ дневника».',
    ask: 'Запись сохранена. Прочитай мой ответ выше. Если хочется, допиши детали.',
  }[analysis];

  if (kind === 'report') return <GuideFrame pose={response ? 'mirror' : 'star'} title="Три записи есть!" action="К отчёту «Мои реакции»"
    onAction={() => go({ tab: 'profile', section: 'reports', type: 'effective_reactions' })}>
    {response && <p>{response}</p>}
    <p>Теперь соберём реакции вместе. Открою раздел «Я» → «Отчёты», где ты выберешь период.</p>
  </GuideFrame>;

  const { test, progress } = nextTestStep(currentUser()?.id, route.candidates);
  if (!test) return null;
  const category = profile.categories.find(c => c.tests.some(t => t.id === test.id));
  const first = !covered && !count;
  const next = remaining === 1 ? 'один тест' : `${remaining} ${plural(remaining, ['тест', 'теста', 'тестов'])}`;
  const title = !count ? 'Начнём с теста?' : count === 3 ? 'Вернёмся к тестам' : `Ещё ${next} до записи`;
  return <GuideFrame pose={response ? 'mirror' : first ? 'book' : 'test'} title={title}
    action={progress ? 'Продолжить тест' : `К тесту · ${category.name.trim()}`}
    onAction={() => go({ tab: 'tests', testId: test.id, resume: Boolean(progress) })}
    alternative={canSkip ? 'Перейти к записи с моими результатами' : null} onAlternative={write}>
    {response && <p>{response}</p>}
    <p>{first
      ? demoStep ? 'Привет! Я дневник Анны. Покажу, как её ответы в тестах связаны с тем, что случилось за день.' : 'Привет! Я твой дневник. Покажу, как связать тесты с событиями твоего дня.'
      : canSkip ? `У тебя уже есть результаты. Можно пройти ещё один тест ${diaryTopic(test.id).topic} или сразу сделать запись.`
        : `Для отчёта нужны все категории. У тебя уже ${covered} из ${total}. Предлагаю тест ${diaryTopic(test.id).topic}.`}</p>
    {first && <p className="guide-question">{demoStep ? 'Ответы и записи уже готовы. Можно начать с любого шага.' : `Предлагаю тест ${diaryTopic(test.id).topic}. Ниже можно выбрать другой. Все тесты бесплатны.`}</p>}
  </GuideFrame>;
}

export function GuideIntro({ resume }) {
  const guide = useGuide();
  if (!guide || guide.collapsed || guide.route.kind !== 'tests') return null;
  return <div className="guide-tip"><Mascot pose="test" />
    <p>{demoStep ? 'Выбери готовые ответы Анны, чтобы сразу увидеть результат. Можно и полистать все вопросы самостоятельно.' : resume ? 'Я сохранил твои ответы. Продолжим с того места, где остановились.' : 'Выбирай то, что обычно бывает у тебя. Если прервёшься, к тесту можно вернуться.'}</p>
  </div>;
}

export function GuidePrice({ report = false }) {
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  if (!guide || isPremium) return null;
  const price = report ? profile.prices.report : profile.prices.diary_answer;
  if (demoStep) return <p className="ui-secondary">В демо {report ? 'отчёт' : 'разбор'} стоит {formatLeaves(price)}. Листики тестовые, реальных списаний нет.</p>;
  if (!report && !guide.route.covered) return <p className="ui-secondary">Запись сохранится бесплатно. Для разбора нужен хотя бы один тест.</p>;
  const cost = report ? `Отчёт стоит ${formatLeaves(price)}.` : `Запись бесплатна. Разбор стоит ${formatLeaves(price)}.`;
  return <p className="ui-secondary">{cost} На балансе {formatLeaves(profile.balance)}.
    {!report && profile.balance < price && ' Сейчас сохраню запись без разбора.'}
  </p>;
}

export function GuideReport({ reportId, onLeave }) {
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  const { navigate } = useAppNav();
  if (!guide) return null;
  if (reportId) return guide.route.reportId === reportId && <GuideFrame pose="star" title={demoStep ? 'Отчёт Анны готов!' : 'Вот твой отчёт!'} compact>
    <p>{demoStep ? 'Посмотри, как изменились реакции Анны. В личном профиле такой отчёт строится по твоим записям.' : 'Найди одну реакцию, которую хочется повторить. В следующий раз запиши, что получилось. Отчёт останется в разделе «Я».'}</p>
  </GuideFrame>;
  if (guide.route.kind !== 'report') return null;
  const shortage = isPremium ? 0 : profile.prices.report - profile.balance;
  return <GuideFrame pose="star" title="Выбери период" compact
    alternative={shortage > 0 ? 'Посмотреть бонусы' : null}
    onAlternative={() => { onLeave(); navigate({ tab: 'profile', page: 'bonuses' }); }}>
    <p>Проверь, сколько записей попадёт в отчёт. За всё время я учту и более ранние записи.</p>
    {shortage > 0 && <p>Для отчёта нужно ещё {formatLeaves(shortage)}. Проверь, за что можно получить листики.</p>}
  </GuideFrame>;
}
