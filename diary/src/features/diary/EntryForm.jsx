import { useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft } from './drafts';
import DictationField from './DictationField';
import { entryExamples, readExampleIndex, rememberNextExample } from './entryExamples';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;

function EntryField({ name, question, example, value, onChange, dictation, disabled }) {
  const id = useId();
  const fieldRef = useRef(null);
  const previous = useRef(value);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.style.height = 'auto';
    if (field.scrollHeight) field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
    if (value !== previous.current && document.activeElement !== field) field.scrollTop = field.scrollHeight;
    previous.current = value;
  }, [value, example]);

  return (
    <div className="flex flex-col gap-3">
      <ClayText as="label" htmlFor={id} text={question} className="text-lg text-balance" />
      <DictationField
        dictation={dictation}
        disabled={disabled}
        label={name === 'event' ? 'Надиктовать событие' : 'Надиктовать реакцию'}
        showTrialHint={name === 'reaction' && !disabled}
      >
        <textarea
          id={id}
          name={name}
          ref={fieldRef}
          rows={2}
          value={value}
          required
          disabled={disabled}
          readOnly={dictation.busy}
          onChange={e => onChange(e.target.value)}
          placeholder={example}
          className="ui-input block resize-none"
        />
      </DictationField>
    </div>
  );
}

export default function EntryForm({ title = 'Что произошло?', initial, draftKey, submitLabel = 'Сохранить', onSubmit, onCancel }) {
  const owner = currentUser()?.id || 'current';
  const [draft, setDraft] = useState(() => readDraft(owner, draftKey, initial));
  const { event, reaction } = draft;
  const [exampleIndex] = useState(readExampleIndex);
  const [eventExample, reactionExample] = entryExamples[exampleIndex];
  useEffect(() => {
    if (!initial) rememberNextExample(exampleIndex);
  }, [initial, exampleIndex]);

  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const change = (field, text) => {
    const next = { ...draft, [field]: text };
    setDraft(next);
    setDraftSaved(saveDraft(owner, draftKey, next));
  };
  const eventDictation = useDictation(text => change('event', appendDictated(event, text)));
  const reactionDictation = useDictation(text => change('reaction', appendDictated(reaction, text)));
  const locked = isSubmitting || eventDictation.busy || reactionDictation.busy;
  const canSubmit = !locked && Boolean(event.trim() && reaction.trim());

  const handleSubmit = async () => {
    if (submittingRef.current || !canSubmit) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit(event.trim(), reaction.trim());
      clearDraft(owner, draftKey);
      setDraft({ event: '', reaction: '' });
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
      <EntryField
        name="event"
        question={title}
        example={eventExample}
        value={event}
        onChange={text => change('event', text)}
        dictation={eventDictation}
        disabled={isSubmitting || reactionDictation.busy}
      />
      <EntryField
        name="reaction"
        question="Какой была твоя реакция?"
        example={reactionExample}
        value={reaction}
        onChange={text => change('reaction', text)}
        dictation={reactionDictation}
        disabled={isSubmitting || eventDictation.busy}
      />
      <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        <button type="button" disabled={!canSubmit} onClick={handleSubmit} className="ui-button ui-button--primary flex-1">
          {isSubmitting ? 'Сохраняю…' : submitLabel}
        </button>
      </div>
      {draftSaved && (event || reaction) && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
