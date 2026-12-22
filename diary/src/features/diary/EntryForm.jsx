import { useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft } from './drafts';
import DictationField from './DictationField';
import { entryPlaceholder, readExampleIndex, rememberNextExample } from './entryExamples';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;

export default function EntryForm({ initial, draftKey, question, rows = 6, quick = false, submitLabel = 'Сохранить', onSubmit, onCancel }) {
  const owner = currentUser()?.id || 'current';
  const [text, setText] = useState(() => readDraft(owner, draftKey, initial));
  const [exampleIndex] = useState(readExampleIndex);
  const placeholder = question || entryPlaceholder(exampleIndex, quick);
  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fieldRef = useRef(null);
  const fieldId = useId();

  useEffect(() => {
    if (!initial && !question) rememberNextExample(exampleIndex);
  }, [initial, question, exampleIndex]);

  useEffect(() => {
    if (question) fieldRef.current?.scrollIntoView({ block: 'nearest' });
  }, [question]);

  const change = value => {
    setText(value);
    setDraftSaved(saveDraft(owner, draftKey, value));
  };
  const dictation = useDictation(phrase => {
    change(appendDictated(text, phrase));
    requestAnimationFrame(() => {
      const field = fieldRef.current;
      if (field) field.scrollTop = field.scrollHeight;
    });
  });
  const locked = isSubmitting || dictation.busy;
  const canSubmit = !locked && Boolean(text.trim());

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.style.height = 'auto';
    if (text && field.scrollHeight) field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
  }, [text, rows]);

  const handleSubmit = async () => {
    if (submittingRef.current || !canSubmit) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit(text.trim());
      clearDraft(owner, draftKey);
      setText('');
      WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      WebApp.showAlert(err.message || 'Не удалось сохранить запись. Попробуйте ещё раз.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const save = (
    <button type="button" disabled={!canSubmit} onClick={handleSubmit} className="ui-button ui-button--primary flex-1">
      {isSubmitting ? 'Сохраняю…' : submitLabel}
    </button>
  );
  return (
    <div className={quick ? 'quick-entry' : 'flex flex-col gap-4'}>
      <ClayText as="label" htmlFor={fieldId} text={quick ? 'Что сегодня произошло?' : 'Дневник, который отвечает'} className="text-lg text-balance" />
      <DictationField dictation={dictation} disabled={isSubmitting} action={quick ? save : null}>
        <div className="entry-input">
          <textarea
            id={fieldId}
            name="text"
            ref={fieldRef}
            rows={quick ? 2 : rows}
            value={text}
            required
            disabled={isSubmitting}
            readOnly={dictation.busy}
            onChange={e => change(e.target.value)}
            placeholder={placeholder}
            className="ui-input resize-none self-stretch"
          />
          {/* В WebKit scrollHeight не учитывает переносы в пустом поле. */}
          {!text && <span aria-hidden="true" className="ui-input invisible whitespace-pre-wrap">{placeholder}</span>}
        </div>
      </DictationField>
      {!quick && <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        {save}
      </div>}
      {draftSaved && text && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
