import { useState, useLayoutEffect, useRef, useId } from 'react';
import { readDraft, saveDraft, clearDraft } from './drafts';
import DictationField from './DictationField';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const EXAMPLE = 'Событие: на встрече коллега перебил меня.\n\nРеакция: мне стало обидно. Захотелось замолчать, хотя было важно закончить мысль.';

export default function EntryForm({ title, initial, draftKey, submitLabel = 'Сохранить', onSubmit, onCancel }) {
  const owner = currentUser()?.id || 'current';
  const [value, setValue] = useState(() => readDraft(owner, draftKey, initial));
  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fieldRef = useRef(null);
  const submittingRef = useRef(false);
  const fieldId = useId();

  const changeValue = text => {
    setValue(text);
    setDraftSaved(saveDraft(owner, draftKey, text));
  };
  const dictation = useDictation(text => {
    changeValue(appendDictated(value, text));
    requestAnimationFrame(() => { if (fieldRef.current) fieldRef.current.scrollTop = fieldRef.current.scrollHeight; });
  });
  const locked = isSubmitting || dictation.busy;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.style.height = 'auto';
    if (field.scrollHeight) field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
  }, [value]);

  const handleSubmit = async () => {
    if (submittingRef.current || locked || !value.trim()) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit(value.trim());
      clearDraft(owner, draftKey);
      setValue('');
      WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      WebApp.showAlert(err.message || 'Не удалось сохранить запись. Попробуйте ещё раз.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <label htmlFor={fieldId} className="text-lg leading-6 font-semibold">{title}</label>
      <DictationField dictation={dictation} disabled={isSubmitting}>
        <textarea
          id={fieldId}
          ref={fieldRef}
          rows={6}
          value={value}
          disabled={isSubmitting}
          readOnly={dictation.busy}
          onChange={(e) => changeValue(e.target.value)}
          placeholder={EXAMPLE}
          className="ui-input resize-none"
        />
      </DictationField>
      <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        <button type="button" disabled={!value.trim() || locked} onClick={handleSubmit} className="ui-button ui-button--primary flex-1">
          {isSubmitting ? 'Сохраняю…' : submitLabel}
        </button>
      </div>
      {draftSaved && value && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
