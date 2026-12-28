import { useId, useState } from 'react';
import ClayText from '../../components/ClayText';
import book from '../../assets/guide/book.webp';
import testsIcon from '../../assets/navigation/tests-clay.webp';
import diaryIcon from '../../assets/navigation/diary-clay.webp';
import reportIcon from '../../assets/navigation/reports-clay.webp';
import './guide.css';

const chapters = [
  ['Первый тест', 'book', testsIcon, 'Привет! Я твой дневник. Начнём с одного бесплатного теста. Так я смогу учитывать твои ответы, когда мы обсудим твой день.'],
  ['Первая запись', 'write', diaryIcon, 'Вспомни один момент дня. Что случилось и как ты отреагировал? Я предложу вопрос по теме твоего теста.'],
  ['Ещё два теста', 'mirror', testsIcon, 'В ответе открой «Зеркало». Что ты узнаёшь в описании своей реакции? Дальше я предложу две новые темы для тестов.'],
  ['Вторая запись', 'write', diaryIcon, 'Опиши другой случай. Например, разговор, который всё ещё крутится в голове. Что ты хотел сказать? А что сказал?'],
  ['Последние два теста', 'test', testsIcon, 'Для отчёта нужен результат в каждой из пяти категорий. Я найду две оставшиеся и помогу выбрать тесты.'],
  ['Третья запись', 'write', diaryIcon, 'А теперь вспомни, когда всё получилось. Как ты поступил? Рассмотрим эту ситуацию в «Зеркале».'],
  ['Мои реакции', 'star', reportIcon, 'Выбери период для отчёта. По твоим записям «Азбука Я» покажет, где твои реакции помогали, а где стоит попробовать другой подход.'],
];

export function Mascot({ pose = 'book' }) {
  const id = useId();
  if (pose !== 'book') return <span aria-hidden="true" className={`guide-book guide-book--${pose}`} />;
  // Силуэт исходного рисунка, чтобы использовать его на любой теме приложения.
  return <svg viewBox="0 0 544 584" aria-hidden="true" className="guide-book">
    <defs>
      <clipPath id={id}>
        <path d="M20 264Q9 190 87 187L88 163Q89 136 112 133Q118 123 149 126L192 122L199 116Q154 75 201 17Q208 10 214 19Q254 65 227 103L269 68Q297 -27 406 42Q416 48 403 54L354 79Q375 81 402 93Q513 69 496 187Q494 204 478 188L464 177L432 479Q430 524 378 518L366 517C408 526 410 565 377 562Q316 564 322 539L322 511L307 509L303 542Q301 550 294 544L279 527L260 545Q251 550 253 536L255 505L204 505Q198 523 200 542Q203 569 149 569C108 570 126 531 158 523L162 509Q80 519 76 471Q73 447 94 425L90 362Q40 319 87 249L88 229C76 250 47 255 29 272Q21 277 20 264ZM245 119L298 116L297 105Q273 104 245 119ZM355 100L378 119L387 120L374 105Z" clipRule="evenodd" />
      </clipPath>
    </defs>
    <image href={book} width="544" height="584" clipPath={`url(#${id})`} />
  </svg>;
}

export function GuidePath({ step, onChoose }) {
  return <ol className="guide-path" aria-label="Семь шагов до отчёта">
    {chapters.map(([name, , icon], index) => {
      const number = index + 1;
      const label = `${number}. ${name}`;
      const art = <img src={icon} width="28" height="28" alt="" draggable="false" />;
      return <li key={name} data-current={step === number || undefined} data-past={step > number || undefined}>
        {onChoose
          ? <button type="button" aria-label={label} aria-pressed={step === number} onClick={() => onChoose(number)}>{art}</button>
          : <span aria-current={step === number ? 'step' : undefined} title={label}>{art}<span className="sr-only">{label}</span></span>}
      </li>;
    })}
  </ol>;
}

export function GuideWelcome() {
  const [step, setStep] = useState(1);
  const [name, pose, , message] = chapters[step - 1];
  return <>
    <h1 className="screen-title"><ClayText text="Азбука Я" /></h1>
    <section className="guide-panel guide-preview" aria-label="Знакомство с приложением">
      <div className="guide-row" aria-live="polite">
        <Mascot key={pose} pose={pose} />
        <div>
          <div className="guide-eyebrow">Шаг {step} из 7</div>
          <h2>{name}</h2>
          <p>{message}</p>
        </div>
      </div>
      <GuidePath step={step} onChoose={setStep} />
      <div className="guide-preview__controls">
        <button type="button" disabled={step === 1} onClick={() => setStep(step - 1)}>← Назад</button>
        <button type="button" onClick={() => setStep(step < 7 ? step + 1 : 1)}>
          {step < 7 ? `${chapters[step][0]} →` : 'К началу ↺'}
        </button>
      </div>
    </section>
    <p className="ui-secondary">Войди, чтобы пройти этот путь на своих данных.</p>
  </>;
}
