import { firstInsight } from './route';
import { Question } from '../diary/DialogTurns';
import { useState } from 'react';
import { useProfile } from '../../context/profile';
import ResultContent from '../../components/ResultContent';
import EntryGame from '../diary/EntryGame';
import AddToEntry from '../diary/EntryAddition';
import ReplyPriority from './Record.jsx';
import { formatLeaves } from '../diary/utils';

export default function Answer({ entry, diary, next, pause, concern }) {
  const { profile, isPremium } = useProfile();
  const [error, show] = useState('');
  const [expanded, expand] = useState(false);
  const pending = diary.isPending(entry.id);
  const excerpt = !pending && firstInsight(entry);
  const retry = async () => {
    show('');
    try { await diary.retryAnalysis(entry.id); }
    catch (e) { show(e.message || 'Не удалось получить ответ. Запись сохранена.'); }
  };
  if (entry.portrait_match_score < 0) return <div className="q-scene">
    <ResultContent content={entry.portrait_match_explanation} contents={false} compact variant="reply" />
    <AddToEntry entry={entry} />
    <button className="ui-button ui-button--primary" onClick={pause}>Вернуться к записи</button>
  </div>;
  return <div className="q-scene">
    {pending && <h2 className="q-title">Запись сохранена</h2>}
    {excerpt && !expanded ? <Question active prompt={excerpt}>
        <ReplyPriority entry={entry} concern={concern} />
      </Question>
      : pending || entry.portrait_match_score != null
      ? <EntryGame entry={entry} pending={pending} concern={concern} />
      : <>
        <p className="q-copy">Запись сохранена. Ответ пока не получен.</p>
        <button className="q-option" onClick={retry}>Запросить ответ{!isPremium && ' · ' + formatLeaves(profile.prices.diary_answer)}</button>
        {error && <p role="alert">{error}</p>}
      </>}
    {((excerpt && !expanded) || (!pending && entry.portrait_match_score == null)) && <AddToEntry entry={entry} />}
    {excerpt && <button className="q-link" aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? 'Свернуть ответ' : 'Весь ответ дневника'}
    </button>}
    {pending ? <button className="q-link" onClick={pause}>Посмотрю в дневнике позже</button>
      : <button className="ui-button ui-button--primary" onClick={() => next('step')}>К моему шагу</button>}
  </div>;
}
