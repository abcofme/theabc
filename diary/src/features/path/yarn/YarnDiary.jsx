import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import Modal from '../../../components/Modal';
import { currentUser } from '../../../utils/platform';
import { entryDraftKey, readDraft } from '../../diary/drafts';
import { setJourney } from '../journey';
import { transferToDiary } from './transfer';

export function OwnWords({ event, initial, close, accept }) {
  const title = event ? 'Своими словами' : 'Своя мысль';
  const [value, setValue] = useState(initial);
  return <Modal title={title} onClose={close} footer={
    <button className="ui-button ui-button--primary" type="button" disabled={!value.trim()}
      onClick={() => accept(value.trim())}>{event ? 'Добавить событие' : 'Добавить мысль'}</button>
  }>
    <textarea className="ui-input" aria-label={title} placeholder={event ? 'Что произошло?' : 'Что тогда пришло в голову?'}
      rows={4} maxLength={1000} value={value} onChange={event => setValue(event.target.value)} />
  </Modal>;
}

export function YarnDraft({ today, go, text, sourceNote = '' }) {
  const [include, setInclude] = useState(false);
  const [error, setError] = useState('');
  const owner = currentUser()?.id || 'current';
  const hasDraft = !!readDraft(owner, entryDraftKey(today)).trim();
  function open() {
    const status = owner === (currentUser()?.id || 'current')
      ? transferToDiary(owner, today, text, include ? sourceNote : '') : 'error';
    if (status !== 'ready') {
      setError(status === 'long' ? 'В черновике не хватает места. Скопируй нужную часть текста.'
        : 'Не удалось открыть черновик. Скопируй текст перед выходом.');
      return;
    }
    setJourney({ guideHidden:true });
    go({ tab:'diary', date:today, compose:true, freshDraft:true });
  }
  return <div className="yarn-draft">
    {sourceNote.trim() && <label>
      <input type="checkbox" checked={include} onChange={event => setInclude(event.target.checked)} />
      Добавить мои слова из знакомства
    </label>}
    <p>{include && sourceNote.trim() + '\n\n'}{text}</p>
    {error && <span role="alert">{error}</span>}
    <button type="button" className="ui-button ui-button--primary" onClick={open}>
      <NotebookPen size={20}/>{hasDraft ? 'Добавить к черновику' : 'Дописать в дневнике'}
    </button>
    <small>В дневнике можно изменить текст и сохранить запись.</small>
  </div>;
}
