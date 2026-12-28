import { useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft, splitEntry } from './drafts';
import { useProfile } from '../../context/profile';
import { formatLeaves } from './utils';
import DictationField from './DictationField';
import { entryPlaceholder, readExampleIndex, rememberNextExample } from './entryExamples';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';
import { GuidePrice } from '../guide/Guide';
import { useGuide } from '../guide/context';
import { isDemo } from '../guide/mode';

const WebApp = window.Telegram.WebApp;

export default function EntryForm({ initial, draftKey, question, focus, rows = 6, quick = false,
  submitLabel = 'Спросить у дневника', onSubmit, onCancel, onOtherQuestion }) {
  const owner = currentUser()?.id || 'current';
  const guide = useGuide();
  const { profile, isPremium } = useProfile();
  const [text, setText] = useState(() => readDraft(owner, draftKey, initial, focus));
  const [exampleIndex] = useState(readExampleIndex);
  const placeholder = focus ? 'Что произошло и как ты на это реагируешь?'
    : question || (isDemo ? 'Что произошло? Как ты отреагировал?' : entryPlaceholder(exampleIndex));
  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fieldRef = useRef(null);
  const formRef = useRef(null);
  const fieldId = useId();

  useEffect(() => {
    if (!isDemo && !initial && !question) rememberNextExample(exampleIndex);
  }, [initial, question, exampleIndex]);

  useEffect(() => {
    if (!question) return;
    // После закрытия теста вернётся нижнее меню. Показываем форму вместе с ценой и кнопкой.
    const frame = requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: focus ? 'center' : 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [question, focus]);

  const change = value => {
    setText(value);
    setDraftSaved(saveDraft(owner, draftKey, value));
  };
  const entry = splitEntry(text, focus);
  const dictation = useDictation(phrase => {
    change(entry.focus && !entry.text ? question + '\n\n' + phrase : appendDictated(text, phrase));
    requestAnimationFrame(() => {
      const field = fieldRef.current;
      if (field) field.scrollTop = field.scrollHeight;
    });
  });
  const locked = isSubmitting || dictation.busy;
  const canSubmit = !locked && Boolean(entry.text);
  const price = profile.prices.diary_answer;
  const canAsk = !focus || isPremium || profile.balance >= price;

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.style.height = 'auto';
    if (text && field.scrollHeight) field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
  }, [text, rows]);

  useLayoutEffect(() => {
    if (!focus) return;
    const field = fieldRef.current;
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, [focus]);

  const handleSubmit = async analyze => {
    if (submittingRef.current || !canSubmit) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit(entry.text, focus ? { focus: entry.focus, analyze } : undefined);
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
    <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(canAsk)} className="ui-button ui-button--primary flex-1 text-balance">
      {isSubmitting ? 'Сохраняю…' : canAsk ? submitLabel : 'Просто сохранить'}
    </button>
  );
  return (
    <div ref={formRef} className={quick ? 'quick-entry' : 'flex flex-col gap-4'}
      style={guide || focus ? { scrollMarginBottom: 'calc(104px + var(--app-bottom-inset))' } : undefined}>
      <ClayText as="label" htmlFor={fieldId} text="Дневник, который отвечает" className="text-lg text-balance" />
      {focus && <p className="ui-secondary" id={fieldId + '-hint'}>Добавь пару слов о ситуации и своей реакции.</p>}
      {quick && <GuidePrice />}
      <DictationField dictation={dictation} disabled={isSubmitting} action={quick ? save : null}>
        <div className="entry-input">
          <textarea
            id={fieldId}
            name="text"
            ref={fieldRef}
            rows={quick ? 2 : rows}
            value={text}
            aria-describedby={focus ? fieldId + '-hint' : undefined}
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
      {focus && !isPremium && <p className="ui-secondary">Ответ дневника стоит {formatLeaves(price)}. На балансе {formatLeaves(profile.balance)}.</p>}
      {!quick && <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        {save}
      </div>}
      {focus && canAsk && <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(false)}
        className="ui-button ui-button--secondary">Просто сохранить</button>}
      {onOtherQuestion && <div className="flex items-center justify-between">
        <button type="button" disabled={locked} onClick={onCancel} className="ui-button ui-button--quiet w-auto!">Позже</button>
        <button type="button" disabled={locked} onClick={onOtherQuestion} className="ui-button ui-button--quiet w-auto!">К другим вопросам</button>
      </div>}
      {draftSaved && text && !isDemo && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
