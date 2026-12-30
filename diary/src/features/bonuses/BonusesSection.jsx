import { useState } from 'react';
import { useProfile } from '../../context/profile';
import ClayText from '../../components/ClayText';
import { Check, ChevronDown, ChevronRight, ChevronUp, FileText, Leaf, Sparkles } from '../../components/ClayIcon';
import { formatLeaves } from '../diary/utils';
import { availableLeaves } from './testRewards';
import './bonuses.css';

const stepArt = import.meta.glob('../../assets/bonuses/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

// Куда вести за невыполненным шагом
function targetOf({ kind, test_id, streak_days }) {
  if (test_id) return { tab: 'tests', testId: test_id };
  if (streak_days) return { tab: 'diary' };
  return {
    portrait: { tab: 'profile', page: 'portrait' },
    diary_answer: { tab: 'diary' },
    report: { tab: 'profile', section: 'reports' },
    friend_invited: { tab: 'profile', section: 'compatibility' },
    compatibility: { tab: 'profile', section: 'compatibility' },
    install_app: { tab: 'profile', page: 'install' },
    light_theme: { theme: 'light' },
  }[kind] || null;
}

function BonusRow({ bonus, onGo }) {
  const artName = bonus.test_id ? 'first_test' : bonus.streak_days ? 'diary_week' : bonus.kind;
  const art = stepArt[`../../assets/bonuses/${artName}.webp`];
  const Icon = { light_theme: Leaf, report: FileText }[bonus.kind];
  const hasArt = Boolean(art || Icon);
  const target = !bonus.done && targetOf(bonus);
  const Tag = target ? 'button' : 'div';
  return (
    <li>
      <Tag
        type={target ? 'button' : undefined}
        onClick={target ? () => onGo(target) : undefined}
        className="bonus-step"
      >
        <span className="bonus-step__visual" aria-hidden="true">
          {art ? <img className="bonus-step__art" src={art} alt="" width={36} height={36} loading="lazy" decoding="async" draggable="false" />
            : Icon && <Icon size={24} className="bonus-step__art" />}
          {(!hasArt || bonus.done) && (
            <span className="bonus-step__mark" data-done={bonus.done || undefined}>
              {bonus.done && <Check size={hasArt ? 10 : 14} />}
            </span>
          )}
        </span>
        <span className="bonus-step__title">
          {bonus.title}
          {bonus.done && <span className="sr-only"> — выполнено</span>}
        </span>
        {!bonus.first_test && bonus.amount > 0 && (
          <span className="bonus-step__amount" data-done={bonus.done || undefined}>
            <span aria-hidden="true">+{bonus.amount.toLocaleString('ru-RU')}</span>
            <span className="sr-only">, {formatLeaves(bonus.amount)} на баланс</span>
          </span>
        )}
        {target && <ChevronRight size={16} />}
      </Tag>
    </li>
  );
}

function groupSteps(bonuses, categories) {
  const stepsByTest = new Map();
  const groups = categories.map(category => {
    const steps = [];
    for (const test of category.tests) stepsByTest.set(test.id, steps);
    return { key: category.id, title: category.name, steps, collapsible: true };
  });
  const streakSteps = [];
  const otherSteps = [];
  for (const bonus of bonuses) {
    const steps = bonus.streak_days ? streakSteps : stepsByTest.get(bonus.test_id) ?? otherSteps;
    steps.push(bonus);
  }
  const testGroups = groups.filter(group => group.steps.length > 0);
  if (streakSteps.length > 0) {
    testGroups.push({ key: 'streak', title: 'Серии записей', steps: streakSteps });
  }
  if (otherSteps.length > 0) {
    testGroups.push({ key: 'other', title: testGroups.length ? 'Другие достижения' : undefined, steps: otherSteps });
  }
  return testGroups;
}

export default function BonusesSection({ bonuses, categories = [], onGo }) {
  const { profile } = useProfile();
  const [expanded, setExpanded] = useState(true);
  if (!bonuses?.length) return <p className="ui-card text-center">Пока нет заданий.</p>;

  const pending = bonuses.filter(bonus => !bonus.done);
  const done = bonuses.length - pending.length;
  // Пока пользователь выбирает первый тест, итог зависит от его выбора.
  const nextTest = pending.find(bonus => bonus.test_id);
  const available = availableLeaves(pending);
  const groups = expanded ? groupSteps(bonuses, categories) : [{ key: 'next', steps: pending.slice(0, 1) }];

  return (
    <section className="bonus-section" aria-labelledby="profile-bonuses-title">
      <header className="bonus-section__header">
        <span className="bonus-section__emblem"><Sparkles size={28} /></span>
        <div>
          <h2 id="profile-bonuses-title"><ClayText text="Твои достижения" /></h2>
          <p className="ui-secondary">
            {nextTest
              ? <>{nextTest.first_test && 'Начни с любого теста. '}В следующих тестах — 1 листик за каждые {nextTest.answers_per_leaf} ответа. Оставшиеся ответы переходят в следующий тест.</>
              : 'Выполняй задания и получай листики на баланс.'}
          </p>
        </div>
      </header>

      <div className="bonus-section__progress">
        <div className="bonus-section__numbers">
          <span>{pending.length ? `Выполнено ${done} из ${bonuses.length}` : 'Все шаги выполнены'}</span>
          {nextTest?.first_test && <span className="bonus-section__available">За первый тест +{formatLeaves(nextTest.amount)}</span>}
          {available > 0 && <span className="bonus-section__available">Впереди +{formatLeaves(available)}</span>}
        </div>
        <div className="bonus-progress" data-complete={pending.length === 0 || undefined} role="progressbar" aria-label="Выполнено шагов" aria-valuemin={0} aria-valuemax={bonuses.length} aria-valuenow={done}>
          <span style={{ width: `${done / bonuses.length * 100}%` }} />
        </div>
      </div>

      <div className="bonus-section__steps-header">
        {(expanded || pending.length > 0) && (
          <span className="ui-section-label"><ClayText text={expanded ? 'Задания' : 'Следующий шаг'} /></span>
        )}
        <button type="button" className="bonus-section__toggle" aria-expanded={expanded} aria-controls="profile-bonus-steps" onClick={() => setExpanded(value => !value)}>
          {expanded ? 'Свернуть' : 'Все шаги'}
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      <div id="profile-bonus-steps">
        {nextTest && !nextTest.first_test && expanded && (
          <p className="ui-muted mb-3">
            У каждого теста указан бонус, если пройти его следующим.
            {nextTest.carried_answers > 0 && ` Уже учтено ответов — ${nextTest.carried_answers} из ${nextTest.answers_per_leaf}.`}
          </p>
        )}
        <div className="space-y-3">
          {groups.map(({ key, title, steps, collapsible }) => {
            if (steps.length === 0) return null;
            const list = (
              <ul className={`bonus-section__steps${collapsible ? ' mt-2' : ''}`} role="list" aria-label={title}>
                {steps.map(bonus => <BonusRow key={bonus.kind} bonus={bonus} onGo={onGo} />)}
              </ul>
            );
            return collapsible ? (
              <details key={key} className="ui-disclosure">
                <summary className="min-h-11 cursor-pointer rounded-[15px] border border-[var(--ui-line)] bg-[var(--ui-inset)] px-3 py-2 text-sm font-semibold">
                  <ClayText text={title} />
                </summary>
                {list}
              </details>
            ) : (
              <div key={key}>
                {title && <h3 className="ui-section-label mb-2"><ClayText text={title} /></h3>}
                {list}
              </div>
            );
          })}
        </div>
        {expanded && (
          <p className="bonus-section__note ui-muted">Бонус за каждый шаг начисляется один раз.{!profile?.free_access && ' Листики можно потратить на функции с ИИ.'}</p>
        )}
      </div>
    </section>
  );
}
