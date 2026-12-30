import { useId, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Send, Trash2 } from 'lucide-react';
import { currentUser } from '../../../utils/platform';
import { api } from '../../../utils/api';
import { readJourney, setJourney } from '../../path/journey';
import { readNote, writeNote } from '../../quest/route';
import { Question } from '../DialogTurns';
import Pondering from '../Pondering';
import DictationField from '../DictationField';
import { appendDictated, useDictation } from '../useDictation';
import { clearDraft, readDraft, saveDraft } from '../drafts';
import { answered, asEntry, edit, firstMode, requestFor, resume, threadKey } from './conversation';
import ModeButtons from './ModeButtons';

const WebApp = window.Telegram.WebApp;

function Transcript({ turns, pending, followUp }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const node = box.current;
    node.scrollTop = node.scrollHeight;
  }, [turns, pending, followUp]);
  return <div ref={box} className="mode-history" role="log" aria-label="Разговор с дневником" tabIndex={0}>
    {turns.map(({ words, reply }, index) => <div key={index} className="mode-pair">
      <p className="dialog-sent"><span className="sr-only">Я. </span>{words}</p>
      <p className="mode-reply"><span className="sr-only">Дневник. </span>{reply}</p>
    </div>)}
    {pending ? <>
      <p className="dialog-sent">{pending}</p>
      <Pondering />
    </> : followUp && <p className="mode-reply">{followUp}</p>}
  </div>;
}

function useComposer(text, writing, scroll) {
  const form = useRef(null);
  const input = useRef(null);
  useLayoutEffect(() => {
    const root = form.current;
    const field = input.current;
    const journal = root.closest('[data-journal]');
    if (journal) journal.dataset.fit = 'short';
    const viewport = window.visualViewport;
    const pane = root.closest('.app-main, .app-overlay .overflow-y-auto');
    let frame;
    const fit = () => {
      if (!pane || !field.offsetHeight || document.activeElement !== field) return;
      const bounds = pane.getBoundingClientRect();
      const bottom = Math.min(bounds.bottom, viewport ? viewport.offsetTop + viewport.height : innerHeight);
      if (journal) journal.style.paddingBottom = Math.max(0, bounds.bottom - bottom) + 'px';
      const rect = field.getBoundingClientRect();
      const shift = Math.min(rect.top - bounds.top - 8, rect.bottom + 68 - bottom);
      if (shift > 0) pane.scrollTop += shift;
    };
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    const blur = () => { if (journal) journal.style.paddingBottom = ''; };
    if (scroll) root.scrollIntoView({ block: 'nearest' });
    field.addEventListener('focus', resize);
    field.addEventListener('blur', blur);
    viewport?.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      field.removeEventListener('focus', resize);
      field.removeEventListener('blur', blur);
      viewport?.removeEventListener('resize', resize);
      if (journal) { delete journal.dataset.fit; blur(); }
    };
  }, [form, input, scroll]);
  useLayoutEffect(() => {
    const field = input.current;
    field.style.height = 'auto';
    field.style.height = Math.min(field.scrollHeight + 3, writing ? 320 : 155) + 'px';
    if (field.selectionStart === text.length) field.scrollTop = field.scrollHeight;
  }, [text, writing]);
  return { form, input };
}

export default function PersonalEditor({ draftKey, focus, question, onSubmit, onCancel, onOtherQuestion,
  pastDay, plainDraft, scrollToDialog, scrollRequestId }) {
  const owner = currentUser()?.id;
  const key = threadKey(owner, draftKey);
  const day = draftKey.split(':')[1];
  const [mode, setMode] = useState(() => plainDraft ? 'note' : firstMode(readJourney().diaryMode));
  const [state, setState] = useState(() => resume(readNote(key), readDraft(owner, draftKey, null, focus)));
  const [preview, showPreview] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [volatile, warn] = useState(false);
  const request = useRef(null);
  const fieldId = useId();
  const writing = mode === 'note' || preview;
  const text = writing ? asEntry(state) : state.words;
  const last = state.turns.at(-1);
  const interview = mode === 'interview';
  const supplied = focus?.question || question;
  const prompt = supplied || (interview ? (pastDay ? 'Какой момент того дня хочется разобрать?' : 'О каком моменте дня хочется рассказать?')
    : 'Что у тебя на уме? Я слушаю.');
  const followUp = interview && last?.mode === 'chat' && !last.reply.endsWith('?')
    ? 'Что для тебя сейчас самое важное в этой истории?' : '';
  const review = Boolean(last && writing);

  const { form, input } = useComposer(text, writing, !!(scrollToDialog || scrollRequestId != null || supplied));
  useLayoutEffect(() => {
    if (!last && busy !== 'reply') return;
    const root = form.current;
    const frame = requestAnimationFrame(() => {
      if (!root.offsetHeight || document.activeElement === input.current) return;
      const pane = root.closest('.app-main, .app-overlay .overflow-y-auto');
      if (!pane) return;
      const bounds = pane.getBoundingClientRect();
      const rect = root.getBoundingClientRect();
      if (rect.bottom > bounds.bottom - 12) pane.scrollTop += rect.bottom - bounds.bottom + 12;
      else if (rect.top < bounds.top) root.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [form, input, last, busy, writing, mode]);
  useLayoutEffect(() => () => { request.current = null; }, []);

  const change = next => {
    setState(next);
    const { turns, draft, remember } = next;
    const saved = saveDraft(owner, draftKey, asEntry(next));
    const thread = writeNote(key, turns.length ? JSON.stringify({ turns, draft, remember }) : '');
    warn(!saved || !thread);
    setError('');
  };
  const update = value => change(edit(state, value, writing));
  const dictation = useDictation(phrase => update(appendDictated(text, phrase)));
  const locked = !!busy || dictation.busy;
  const choose = next => {
    if (locked) return;
    setMode(next);
    showPreview(false);
    setError('');
    setJourney({ diaryMode: next, guideHidden: true });
    WebApp.HapticFeedback?.selectionChanged();
  };

  const discard = () => WebApp.showConfirm('Убрать этот разговор и его черновик? Сохранённые записи останутся.', ok => {
    if (ok && !request.current) {
      change(resume('', ''));
      showPreview(false);
    }
  });

  const submit = async () => {
    if (request.current || locked || !text.trim()) return;
    if (text.length > (writing ? 24000 : 6000)) {
      setError(writing ? 'Сократи запись до 24 000 знаков.' : 'Отправь часть текста, до 6 000 знаков за раз.');
      return;
    }
    const token = {};
    request.current = token;
    const current = () => request.current === token && owner === currentUser()?.id;
    const before = readDraft(owner, draftKey, null, focus);
    setBusy(writing ? 'save' : 'reply');
    setError('');
    try {
      if (writing) {
        const options = { analyze: false };
        if (focus) options.focus = focus;
        else if (supplied) options.dialogue_question = supplied;
        await onSubmit(text.trim(), options);
        if (readDraft(owner, draftKey, null, focus) === before) clearDraft(owner, draftKey);
        writeNote(key, '');
        if (current()) {
          setState(resume('', ''));
          showPreview(false);
        }
        WebApp.HapticFeedback?.notificationOccurred('success');
        return;
      }
      const result = await api('/api/diary/conversation', {
        method: 'POST', body: requestFor(state, mode, day, supplied),
      });
      if (!current()) return;
      if (readDraft(owner, draftKey, null, focus) !== before) {
        setError('Черновик изменился в другой вкладке. Открой дневник заново.');
        return;
      }
      const next = answered(state, mode, result);
      change(next);
      if (interview && next.turns.filter(t => t.mode === 'interview').length === 3) showPreview(true);
    } catch (e) {
      if (!current()) return;
      setError(e.status === 429 ? 'Пора сделать паузу. Можно сохранить запись или продолжить позже.'
        : e.status && e.message && !e.message.includes('[object') ? e.message
          : 'Нет ответа. Текст остался здесь. Попробуй ещё раз.');
    } finally {
      if (current()) {
        request.current = null;
        setBusy(null);
      }
    }
  };
  const label = writing ? 'Сохранить запись' : interview ? 'Ответить' : 'Отправить';
  const action = <button type="button" className="ui-button ui-button--primary"
    disabled={locked || !text.trim()} onClick={submit}>
    {busy === 'save' ? 'Сохраняю…' : busy === 'reply' ? 'Думаю…' : <>
      {!writing && <Send size={17} aria-hidden="true" />}{label}
    </>}
  </button>;

  return <div className="quick-entry dialog-editor mode-editor" ref={form} data-writing={writing}>
    <ModeButtons mode={mode} choose={choose} disabled={locked} />
    {review ? <div className="mode-review">
      <label htmlFor={fieldId}>Твоя запись</label>
      <small>Проверь и поправь текст перед сохранением.</small>
    </div> : writing ? (supplied && <label className="mode-topic" htmlFor={fieldId}>{supplied}</label>)
      : last || busy === 'reply' ? <Transcript turns={state.turns} pending={busy === 'reply' ? state.words : ''} followUp={followUp} />
      : <Question active fieldId={fieldId} prompt={prompt} listening={dictation.state === 'recording'} />}
    {!writing && <label className="mode-memory">
      <input type="checkbox" className="ui-checkbox" checked={state.remember} disabled={locked}
        onChange={event => change({ ...state, remember: event.target.checked })} />
      Учесть записи за неделю и тесты
    </label>}
    <DictationField dictation={dictation} disabled={!!busy} action={action}>
      <div className="entry-input">
        <textarea id={fieldId} ref={input} name="text" className="ui-input resize-none"
          aria-label={writing ? 'Текст записи' : interview ? 'Твой ответ' : 'Сообщение дневнику'}
          rows={writing ? 5 : 2} value={busy === 'reply' ? '' : text}
          disabled={!!busy} readOnly={dictation.busy} onChange={event => update(event.target.value)}
          placeholder={dictation.state === 'recording' ? 'Я слушаю…' : writing ? 'Что хочется запомнить?'
            : interview ? 'Твой ответ…' : 'Твоё сообщение…'} />
      </div>
    </DictationField>
    {volatile && <p className="ui-secondary" role="status">Черновик доступен до закрытия страницы.</p>}
    {error && <p role="alert" className="mode-error">{error}</p>}
    {review && <details className="mode-original">
      <summary>Мои слова</summary>
      {state.turns.map((turn, index) => <p key={index}>{turn.words}</p>)}
    </details>}
    {last && <div className="mode-tools">
      <button type="button" className="ui-button ui-button--secondary" disabled={locked}
        onClick={() => review ? (preview ? showPreview(false) : choose(last.mode)) : showPreview(true)}>
        <BookOpen size={18} />{review ? 'К разговору' : 'Собрать запись'}
      </button>
      <button type="button" className="ui-icon-button" disabled={locked} aria-label="Убрать разговор" onClick={discard}>
        <Trash2 size={18} />
      </button>
    </div>}
    {(onCancel || onOtherQuestion) && <div className="dialog-actions">
      {onCancel && <button type="button" disabled={locked} onClick={onCancel}>Позже</button>}
      {onOtherQuestion && <button type="button" disabled={locked} onClick={onOtherQuestion}>К другим вопросам</button>}
    </div>}
  </div>;
}
