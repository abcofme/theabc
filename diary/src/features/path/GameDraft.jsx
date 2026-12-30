import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { currentUser } from '../../utils/platform';
import { entryDraftKey, readDraft } from '../diary/drafts';
import { setJourney } from './journey';
import { transferToDiary } from './yarn/transfer';

import './game-draft.css';

export default function GameDraft({ today, go, text, sourceNote = '', link }) {
  const [include, setInclude] = useState(false);
  const [error, setError] = useState('');
  const [unlinked, markUnlinked] = useState(false);
  const owner = currentUser()?.id || 'current';
  const hasDraft = !!readDraft(owner, entryDraftKey(today)).trim();
  function edit() {
    setJourney({ guideHidden:true });
    go({ tab:'diary', date:today, compose:true, freshDraft:true });
  }
  function open() {
    markUnlinked(false);
    const status = owner === (currentUser()?.id || 'current')
      ? transferToDiary(owner, today, text, include ? sourceNote : '') : 'error';
    if (status !== 'ready') {
      setError(status === 'long' ? 'В черновике не хватает места. Скопируй нужную часть текста.'
        : 'Не удалось открыть черновик. Скопируй текст перед выходом.');
      return;
    }
    if (link && !link(owner)) {
      markUnlinked(true);
      setError('Текст уже в черновике. Не удалось связать его с историей сна.');
      return;
    }
    edit();
  }
  return <div className="game-draft">
    {sourceNote.trim() && <label>
      <input type="checkbox" checked={include} onChange={event => setInclude(event.target.checked)} />
      Добавить мои слова из знакомства
    </label>}
    <p>{include && sourceNote.trim() + '\n\n'}{text}</p>
    {error && <span role="alert">{error}</span>}
    {unlinked && <button className="ui-button ui-button--secondary" type="button"
      onClick={edit}>Открыть черновик</button>}
    <button type="button" className="ui-button ui-button--primary" onClick={open}>
      <NotebookPen size={20}/>{hasDraft ? 'Добавить к черновику' : 'Записать в дневник'}
    </button>
    <small>Проверь и сохрани запись в дневнике. Тогда твои ответы войдут в отчёты за этот период.</small>
  </div>;
}
