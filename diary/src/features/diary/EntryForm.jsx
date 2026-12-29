import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft } from './drafts';
import { useProfile } from '../../context/profile';
import { analysisLock, formatLeaves } from './utils';
import DictationField from './DictationField';
import { entryPlaceholder, readExampleIndex, rememberNextExample } from './entryExamples';
import { appendDictated, useDictation } from './useDictation';
import { currentUser, isTestSite } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const DialogEditor = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./DialogEditor')) : null;

export default function EntryForm(props) {
  if (DialogEditor && !props.initial) return <Suspense fallback={<div className="h-52" />}>
    <DialogEditor {...props} Editor={EntryEditor} />
  </Suspense>;
  return <EntryEditor {...props} />;
}

function EntryEditor({ initial, draftKey, question, focus, cardQuestion, rows = 6, quick = false,
  dialogue,
  askBeforeAnalysis = false, scrollRequestId,
  submitLabel = 'Спросить у дневника', onSubmit, onCancel, onOtherQuestion }) {
  const owner = currentUser()?.id || 'current';
  const { profile, isPremium } = useProfile();
  const [text, setText] = useState(() => readDraft(owner, draftKey, initial, focus));
  const [exampleIndex] = useState(readExampleIndex);
  const title = focus?.question || initial?.journey?.question || initial?.journey?.dialogue || cardQuestion;
  const placeholder = title ? 'Добавь пару слов о ситуации и своей реакции.'
    : question || entryPlaceholder(exampleIndex);
  const [draftSaved, setDraftSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fieldRef = useRef(null);
  const formRef = useRef(null);
  const fieldId = useId();
  const compose = isTestSite && scrollRequestId != null;
  const scrollDialog = dialogue?.scroll;

  useEffect(() => {
    if (!initial && !question && !dialogue) rememberNextExample(exampleIndex);
  }, [initial, question, exampleIndex, dialogue]);

  useEffect(() => {
    if (!question && !compose && !scrollDialog) return;
    // После закрытия теста вернётся нижнее меню. Показываем форму вместе с ценой и кнопкой.
    const frame = requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: focus || compose || scrollDialog ? 'center' : 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [question, focus, compose, scrollRequestId, scrollDialog]);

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
  const isDialog = !!dialogue;
  useEffect(() => {
    if (isDialog && dictation.state === 'recording') formRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isDialog, dictation.state]);
  const canSubmit = !locked && Boolean(text.trim());
  const price = profile.prices.diary_answer;
  const offerChoice = isTestSite && askBeforeAnalysis && !initial;
  const lock = offerChoice ? analysisLock(profile) : null;
  const canAsk = offerChoice ? !lock : !focus || isPremium || profile.balance >= price;
  const saveLabel = offerChoice ? 'Сохранить запись' : 'Просто сохранить';
  const showPrice = offerChoice ? lock?.action !== 'tests' : focus && !isPremium;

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
      await onSubmit(text.trim(), focus ? { focus, analyze }
        : dialogue ? { analyze, dialogue_question: dialogue.prompt } : offerChoice ? { analyze } : undefined);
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

  const heading = lock?.action === 'tests' ? 'Что сейчас на уме?' : 'Дневник, который отвечает';
  const label = <ClayText as="label" htmlFor={fieldId} text={title || heading} className="text-lg text-balance" />;
  const save = (
    <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(canAsk)} className="ui-button ui-button--primary flex-1 text-balance">
      {isSubmitting ? 'Сохраняю…' : canAsk ? submitLabel : saveLabel}
    </button>
  );
  return (
    <div ref={formRef} className={dialogue ? 'quick-entry dialog-editor' : quick ? 'quick-entry' : 'flex flex-col gap-4'}
      role={dialogue ? 'group' : undefined} aria-label={dialogue ? 'Диалог с дневником' : undefined}
      style={focus || compose || dialogue ? { scrollMarginBottom: 'calc(104px + var(--app-bottom-inset))' } : undefined}>
      {dialogue ? dialogue.header({ fieldId, locked, dictation }) : title ? <h2 className="text-balance">{label}</h2> : label}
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
            onFocus={dialogue && !focus ? () => formRef.current?.scrollIntoView({ block: 'nearest' }) : undefined}
            onChange={e => change(e.target.value)}
            placeholder={dialogue ? (dictation.state === 'recording' ? 'Я слушаю…' : 'Твоё сообщение…') : placeholder}
            className="ui-input resize-none self-stretch"
          />
          {/* В WebKit scrollHeight не учитывает переносы в пустом поле. */}
          {!text && !dialogue && <span aria-hidden="true" className="ui-input invisible whitespace-pre-wrap">{placeholder}</span>}
        </div>
      </DictationField>
      {dialogue && <div className="dialog-actions">
        {canAsk && <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(false)}>Сохранить без ответа</button>}
        {onCancel && <button type="button" disabled={locked} onClick={onCancel}>Позже</button>}
        {onOtherQuestion && <button type="button" disabled={locked} onClick={onOtherQuestion}>К другим вопросам</button>}
      </div>}
      {dialogue && canAsk && !isPremium && <p className="dialog-price">
        Ответ — {formatLeaves(price)} · На балансе {formatLeaves(profile.balance)}
      </p>}
      {showPrice && !dialogue && <p className="ui-secondary">
        {isPremium ? 'Ответ входит в Premium.' : `Ответ дневника стоит ${formatLeaves(price)}. На балансе ${formatLeaves(profile.balance)}.`}
        {offerChoice && ' Сохранить без ответа можно бесплатно.'}
      </p>}
      {!quick && <div className="flex gap-3">
        {onCancel && <button type="button" onClick={onCancel} disabled={locked} className="ui-button ui-button--outline w-auto!">Позже</button>}
        {save}
      </div>}
      {!dialogue && (focus || offerChoice) && canAsk && <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(false)}
        className="ui-button ui-button--secondary">{saveLabel}</button>}
      {!dialogue && onOtherQuestion && <div className="flex items-center justify-between">
        <button type="button" disabled={locked} onClick={onCancel} className="ui-button ui-button--quiet w-auto!">Позже</button>
        <button type="button" disabled={locked} onClick={onOtherQuestion} className="ui-button ui-button--quiet w-auto!">К другим вопросам</button>
      </div>}
      {draftSaved && text && <p className="ui-muted">Черновик сохранён на этом устройстве</p>}
    </div>
  );
}
