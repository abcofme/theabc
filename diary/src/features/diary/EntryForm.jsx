import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useId } from 'react';
import { Check } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { readDraft, saveDraft, clearDraft } from './drafts';
import { initialWords, insertQuestion } from './questions';
import { useProfile } from '../../context/profile';
import { analysisLock, formatLeaves } from './utils';
import DictationField from './DictationField';
import { appendDictated, useDictation } from './useDictation';
import { currentUser } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const DialogEditor = lazy(() => import('./DialogEditor'));
const PersonalEditor = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./modes/PersonalEditor')) : null;

export default function EntryForm(props) {
  if (PersonalEditor && !props.initial && !props.guide) return <Suspense fallback={<div className="h-52" />}>
    <PersonalEditor key={props.draftKey} {...props} />
  </Suspense>;
  if (!props.initial) return <Suspense fallback={<div className="h-52" />}>
    <DialogEditor {...props} Editor={EntryEditor} />
  </Suspense>;
  return <EntryEditor {...props} />;
}

// Высоту доступного места определяет сама вкладка, уже без панелей Telegram
// и навигации. Выбираем самое просторное оформление, при котором видна вся
// карточка, включая подсказки, цену и действия. История остаётся ниже.
function fitJournal(journal, card, field, pane) {
  const available = pane.clientHeight - parseFloat(getComputedStyle(pane).paddingTop) - 12;
  // В обычном дневнике календарь и неделя всегда над формой.
  // При нехватке места прокручиваем страницу, сохраняя порядок блоков.
  const regular = !card.classList.contains('quest');
  const sizes = regular ? ['full', 'snug', 'compact', 'short']
    : ['full', 'snug', 'compact', 'short', 'minimal', 'editor'];
  let room;
  for (const size of sizes) {
    if (journal.dataset.fit !== size) journal.dataset.fit = size;
    const used = card.getBoundingClientRect().bottom - journal.getBoundingClientRect().top;
    room = Math.floor(available - used + field.getBoundingClientRect().height);
    if (room >= (regular ? 116 : size === 'short' ? 48 : 56)) break;
  }
  // Длинная запись может занять место подсказки под кнопками.
  // Сохранение остаётся на экране, пояснение доступно при прокрутке.
  if (regular && room < 116) {
    const save = card.querySelector('.dialog-editor .ui-button--primary');
    if (save) {
      const afterSave = card.getBoundingClientRect().bottom - save.getBoundingClientRect().bottom;
      room = Math.min(170, room + Math.max(0, afterSave - 8));
    }
  }
  return Math.min(360, Math.max(regular ? 96 : 48, room));
}

function useDialogViewport(isDialog, formRef, fieldRef) {
  // Клавиатура может изменить либо высоту страницы, либо только видимую часть окна.
  // Пока пишем, оставляем место под кнопками. Длинный текст прокручивается в поле.
  useLayoutEffect(() => {
    if (!isDialog) return;
    const field = fieldRef.current;
    const form = formRef.current;
    const pane = form.closest('.app-main, .app-overlay .overflow-y-auto');
    if (!pane) return;
    const card = form.closest('.journal-body > .dialog-box');
    const journal = card?.closest('[data-journal]');
    const viewport = window.visualViewport;
    const target = card || form;
    let keyboardScroll = 0;
    const fit = () => {
      if (!form.offsetHeight) return;
      const bounds = pane.getBoundingClientRect();
      const top = Math.max(bounds.top, viewport?.offsetTop ?? 0) + 10;
      const visibleEnd = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const bottom = Math.min(bounds.bottom, visibleEnd) - 12;
      if (bottom <= top) return;
      const focused = document.activeElement === field;
      // В WebView клавиатура может перекрывать вкладку, не меняя её высоты.
      // Оставляем запас даже в пустом дневнике, где иначе некуда сдвинуть форму.
      const overlap = Math.ceil(bounds.bottom - visibleEnd);
      if (journal && overlap > 0 && focused) {
        journal.style.paddingBottom = `${overlap + 12}px`;
      } else if (journal && overlap <= 0 && journal.style.paddingBottom) {
        if (Math.abs(pane.scrollTop - keyboardScroll) < 1) pane.scrollTop = 0;
        journal.style.paddingBottom = '';
        keyboardScroll = 0;
      }
      // Перебор компоновок не должен менять позицию прокрутки в WebKit.
      const scroll = pane.scrollTop;
      const room = journal ? fitJournal(journal, card, field, pane) : 360;
      if (pane.scrollTop !== scroll) pane.scrollTop = scroll;
      const rect = target.getBoundingClientRect();
      const input = field.getBoundingClientRect();
      const withQuestion = bottom - top - (rect.height - input.height);
      const space = journal && withQuestion >= 48 ? withQuestion : bottom - top - (rect.bottom - input.bottom);
      const height = Math.min(room, Math.max(journal ? 48 : 60, Math.floor(space)));
      if (field.style.getPropertyValue('--writing-height') !== `${height}px`) {
        field.style.setProperty('--writing-height', `${height}px`);
        if (focused && field.selectionStart === field.value.length) {
          field.scrollTop = field.scrollHeight;
        }
      }
      if (!focused) return;
      const box = target.getBoundingClientRect();
      const start = box.height <= bottom - top ? box.top : field.getBoundingClientRect().top;
      const shift = Math.min(start - top, Math.max(0, box.bottom - bottom));
      if (Math.abs(shift) >= 1) {
        const fromTop = Math.abs(pane.scrollTop - keyboardScroll) < 1;
        pane.scrollTop += shift;
        if (fromTop) keyboardScroll = pane.scrollTop;
      }
    };
    let frame;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    const observer = new ResizeObserver(schedule);
    if (journal) {
      observer.observe(card);
      journal.querySelectorAll('.diary-header, .calendar-week, .journal-body > .week-panel').forEach(node => observer.observe(node));
    }
    observer.observe(pane);
    observer.observe(form);
    field.addEventListener('focus', fit);
    viewport?.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (journal) {
        journal.style.paddingBottom = '';
        delete journal.dataset.fit;
      }
      field.removeEventListener('focus', fit);
      viewport?.removeEventListener('resize', schedule);
    };
  }, [isDialog, formRef, fieldRef]);
}

function EntryEditor({ initial, draftKey, question, focus, cardQuestion, rows = 6, quick = false,
  dialogue, journal, plainDraft,
  askBeforeAnalysis = false, scrollRequestId,
  submitLabel = 'Спросить у дневника', onSubmit, onCancel, onOtherQuestion }) {
  const owner = currentUser()?.id || 'current';
  const { profile, isPremium } = useProfile();
  // В знакомстве текст принадлежит маршруту. Обычный черновик этого дня
  // может существовать независимо, в том числе для того же вопроса теста.
  const guide = dialogue?.guide;
  const [draft, setText] = useState(() => guide ? '' : initialWords(
    readDraft(owner, draftKey, initial, focus), !initial && (focus?.question || question)
  ));
  const text = guide ? guide.note : draft;
  const title = focus?.question || initial?.journey?.question || initial?.journey?.dialogue || cardQuestion;
  const placeholder = title ? 'Добавь пару слов о ситуации и своей реакции.'
    : question || 'Что произошло и как тебе было?';
  const [draftSaved, setDraftSaved] = useState(false);
  const draftNotice = draftSaved && text ? 'Черновик сохранён на этом устройстве' : '';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const fieldRef = useRef(null);
  const formRef = useRef(null);
  const fieldId = useId();
  const compose = scrollRequestId != null;
  const scrollDialog = dialogue?.scroll;
  const guided = Boolean(guide);

  useEffect(() => {
    if (plainDraft) {
      // Текст присоединяется в конце. Прокручиваем только поле и не вызываем клавиатуру.
      const field = fieldRef.current;
      field.scrollTop = field.scrollHeight;
      return;
    }
    if (!question && !compose && !scrollDialog) return;
    // После закрытия теста вернётся нижнее меню. Показываем форму вместе с ценой и кнопкой.
    const frame = requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: !guided && (focus || compose || scrollDialog) ? 'center' : 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [question, focus, compose, scrollRequestId, scrollDialog, guided, plainDraft]);

  const change = value => {
    if (guide) return guide.onNote(value);
    setText(value);
    setDraftSaved(saveDraft(owner, draftKey, value));
  };
  const insert = (prompt, replace) => {
    change(insertQuestion(text === replace ? '' : text, prompt));
    document.getElementById(fieldId)?.focus({ preventScroll: true });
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
  useDialogViewport(isDialog, formRef, fieldRef);
  useEffect(() => {
    if (isDialog && dictation.state === 'recording') formRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isDialog, dictation.state]);
  const canSubmit = !locked && Boolean(text.trim());
  const price = profile.prices?.diary_answer;
  const offerChoice = askBeforeAnalysis && !initial;
  const lock = offerChoice ? analysisLock(profile) : null;
  const canAsk = (!guide || offerChoice) && (offerChoice ? !lock : !focus || isPremium || profile.balance >= price);
  const saveLabel = offerChoice ? 'Сохранить запись' : 'Просто сохранить';
  const showPrice = !profile.free_access && (offerChoice ? lock?.action !== 'tests' : focus && !isPremium);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    field.style.height = 'auto';
    if (text && field.scrollHeight) field.style.height = `${Math.min(field.scrollHeight + 2, 360)}px`;
    if (isDialog && document.activeElement === field && field.selectionStart === text.length) {
      field.scrollTop = field.scrollHeight;
    }
  }, [text, rows, isDialog]);

  useLayoutEffect(() => {
    if (!focus || guide) return;
    const field = fieldRef.current;
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, [focus, guide]);

  const handleSubmit = async analyze => {
    if (submittingRef.current || !canSubmit) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit(text.trim(), focus ? { focus, analyze }
        : dialogue ? { analyze, dialogue_question: dialogue.prompt } : offerChoice ? { analyze } : undefined);
      if (!guide) {
        clearDraft(owner, draftKey);
        setText('');
      }
      WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      if (guide && focus && err.status === 409) dialogue.onFocusConflict();
      else WebApp.showAlert(err.message || 'Не удалось сохранить запись. Попробуйте ещё раз.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const heading = lock?.action === 'tests' ? 'Что сейчас на уме?' : 'Дневник, который отвечает';
  const label = <ClayText as="label" htmlFor={fieldId} text={title || heading} className="text-lg text-balance" />;
  const save = (
    <button type="button" disabled={!canSubmit} onClick={() => handleSubmit(canAsk)} className="ui-button ui-button--primary flex-1 text-balance">
      {isSubmitting ? 'Сохраняю…' : guide && canAsk ? 'Получить ответ' : canAsk || guide ? submitLabel : saveLabel}
    </button>
  );
  return (
    <div ref={formRef} className={dialogue ? 'quick-entry dialog-editor' : quick ? 'quick-entry' : 'flex flex-col gap-4'}
      role={dialogue ? 'group' : undefined} aria-label={dialogue ? 'Диалог с дневником' : undefined}
      style={focus || compose || dialogue ? { scrollMarginBottom: 'var(--entry-scroll-gap, calc(104px + var(--app-bottom-inset)))' } : undefined}>
      {dialogue ? dialogue.header({ fieldId, locked, dictation, text, insert }) : title ? <h2 className="text-balance">{label}</h2> : label}
      <DictationField dictation={dictation} disabled={isSubmitting} action={quick ? dialogue?.consent ?? save : null}>
        <div className="entry-input">
          <textarea
            id={fieldId}
            name="text"
            ref={fieldRef}
            rows={quick ? 2 : rows}
            value={text}
            required={!dialogue?.consent}
            disabled={isSubmitting}
            readOnly={dictation.busy}
            onChange={e => change(e.target.value)}
            placeholder={dialogue ? (dictation.state === 'recording' ? 'Я слушаю…' : dialogue.placeholder || 'Твоё сообщение…') : placeholder}
            className="ui-input resize-none self-stretch"
          />
          {journal && draftNotice && <Check className="draft-mark" size={17} aria-label={draftNotice} title={draftNotice} />}
          {/* В WebKit scrollHeight не учитывает переносы в пустом поле. */}
          {!text && !dialogue && <span aria-hidden="true" className="ui-input invisible whitespace-pre-wrap">{placeholder}</span>}
        </div>
      </DictationField>
      {guide ? <>
        {canAsk && <button type="button" className="ui-button ui-button--secondary" disabled={!canSubmit} onClick={() => handleSubmit(false)}>
          {profile.free_access ? 'Сохранить без ответа' : 'Сохранить бесплатно без ответа'}</button>}
        {dialogue.controls({ locked, canAsk })}</> : dialogue && <div className="dialog-actions">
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
      {!journal && draftNotice && <p className="ui-muted">{draftNotice}</p>}
    </div>
  );
}
