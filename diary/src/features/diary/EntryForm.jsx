import { useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft } from './drafts';
import DictationField from './DictationField';
import { entryPlaceholder, readExampleIndex, rememberNextExample } from './entryExamples';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';
import { GuidePrice } from '../guide/Guide';
import { useGuide } from '../guide/context';
import { demoStep } from '../guide/mode';
import { useProfile } from '../../context/profile';

const WebApp = window.Telegram.WebApp;

export default function EntryForm({ initial, draftKey, question, rows = 6, quick = false, submitLabel = 'Спросить у дневника', onSubmit, onCancel }) {
  const owner = currentUser()?.id || 'current';
  const guide = useGuide();
  const { profile } = useProfile();
  const example = demoStep && !initial && guide.route.kind === 'entry' ? profile.demoEntries[guide.route.count] : '';
  const [text, setText] = useState(() => readDraft(owner, draftKey, initial) || example);
  const [exampleIndex] = useState(readExampleIndex);
  const placeholder = question || entryPlaceholder(exampleIndex);
  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fieldRef = useRef(null);
  const formRef = useRef(null);
  const guided = Boolean(guide);
  const fieldId = useId();

  useEffect(() => {
    if (!demoStep && !initial && !question) rememberNextExample(exampleIndex);
  }, [initial, question, exampleIndex]);

  useEffect(() => {
    if (!question) return;
    if (!guided) return fieldRef.current?.scrollIntoView({ block: 'nearest' });
    // После закрытия теста вернётся нижнее меню. Показываем форму вместе с ценой и кнопкой.
    const frame = requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [question, guided]);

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
    <button type="button" disabled={!canSubmit} onClick={handleSubmit} className="ui-button ui-button--primary flex-1 text-balance">
      {isSubmitting ? 'Сохраняю…' : submitLabel}
    </button>
  );
  return (
    <div ref={formRef} className={quick ? 'quick-entry' : 'flex flex-col gap-4'}
      style={guided ? { scrollMarginBottom: 'calc(104px + var(--app-bottom-inset))' } : undefined}>
      <ClayText as="label" htmlFor={fieldId} text="Дневник, который отвечает" className="text-lg text-balance" />
      {quick && <GuidePrice />}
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
      {!quick && <GuidePrice />}
      {!quick && <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        {save}
      </div>}
      {draftSaved && text && !demoStep && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
