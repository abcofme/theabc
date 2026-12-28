import { useId } from 'react';
import ClayText from '../../components/ClayText';
import book from '../../assets/guide/book.webp';
import testsIcon from '../../assets/navigation/tests-clay.webp';
import diaryIcon from '../../assets/navigation/diary-clay.webp';
import reportIcon from '../../assets/navigation/reports-clay.webp';
import './guide.css';

const chapters = [
  ['Первый тест', testsIcon],
  ['Первая запись', diaryIcon],
  ['Ещё два теста', testsIcon],
  ['Вторая запись', diaryIcon],
  ['Последние два теста', testsIcon],
  ['Третья запись', diaryIcon],
  ['Мои реакции', reportIcon],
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

export function GuidePath({ step }) {
  return <ol className="guide-path" aria-label="Семь шагов до отчёта">
    {chapters.map(([name, icon], index) => {
      const number = index + 1;
      const label = `${number}. ${name}`;
      const art = <img src={icon} width="28" height="28" alt="" draggable="false" />;
      return <li key={name} data-current={step === number || undefined} data-past={step > number || undefined}>
        <span aria-current={step === number ? 'step' : undefined} title={label}>{art}<span className="sr-only">{label}</span></span>
      </li>;
    })}
  </ol>;
}

export function GuideWelcome() {
  return <>
    <h1 className="screen-title"><ClayText text="Азбука Я" /></h1>
    <section className="guide-panel guide-preview" aria-label="Знакомство с приложением">
      <div className="guide-row" aria-live="polite">
        <Mascot />
        <div>
          <div className="guide-eyebrow">Шаг 1 из 7</div>
          <h2>Первый тест</h2>
          <p>Привет! Я твой дневник. Проведу тебя от первого теста до отчёта. Остальные разделы откроются после обучения.</p>
        </div>
      </div>
      <GuidePath step={1} />
    </section>
    <p className="ui-secondary">Войди, чтобы пройти этот путь на своих данных.</p>
  </>;
}
