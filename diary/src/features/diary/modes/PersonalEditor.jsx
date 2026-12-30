import { useContext, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, MessageCircle, Send, Trash2 } from 'lucide-react';
import { useBackDepth } from '../../../navigation/backStack';
import { currentUser } from '../../../utils/platform';
import { api } from '../../../utils/api';
import { readJourney, setJourney } from '../../path/journey';
import { ChatJournal } from './ChatJournal';
import { readActive, storeActive } from './activeDraft';
import { Question } from '../DialogTurns';
import Pondering from '../Pondering';
import DictationField from '../DictationField';
import { appendDictated, useDictation } from '../useDictation';
import { clearDraft, readDraft, saveDraft } from '../drafts';
import { includesQuestion, initialWords } from '../questions';
import { answered, asEntry, beginMessage, edit, firstMode, preparedStory, requestFor, restoreMessage, resume,
  storySource, threadKey } from './conversation';
import DiaryChat from './DiaryChat';
import ModeButtons from './ModeButtons';

const WebApp = window.Telegram.WebApp;

function PrepareStory({ state, change, back, owner, draftKey, focus }) {
  const [issue, setIssue] = useState('');
  const [attempt, retry] = useState(0);
  const ready = useEffectEvent(draft => {
    if (owner !== currentUser()?.id) return;
    change(preparedStory(state, draft));
  });
  useEffect(() => {
    const before = readDraft(owner, draftKey, null, focus);
    let active = true;
    const start = setTimeout(async () => {
      try {
        const { summary } = await api('/api/diary/conversation/entry', { method: 'POST', body: storySource(state) });
        if (!active) return;
        if (readDraft(owner, draftKey, null, focus) !== before) {
          setIssue('Черновик изменился в другой вкладке. Открой дневник заново.');
          return;
        }
        ready(summary);
      } catch (error) {
        if (active) setIssue(error.status === 422 ? error.message : 'Не получилось составить запись. Переписка сохранена.');
      }
    }, 0);
    return () => { active = false; clearTimeout(start); };
  }, [state, attempt, owner, draftKey, focus]);
  return <>
    {issue ? <>
      <p className="mode-error" role="alert">{issue}</p>
      <button type="button" className="ui-button ui-button--primary"
        onClick={() => { setIssue(''); retry(n => n + 1); }}>Попробовать ещё раз</button>
      <button type="button" className="ui-button ui-button--quiet"
        onClick={() => change(preparedStory(state, state.prepared ? state.draft : ''))}>Написать самостоятельно</button>
    </> : <Pondering />}
    <button type="button" className="ui-button ui-button--secondary" onClick={back}>К разговору</button>
  </>;
}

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

function useComposer(text, writing, scroll, chat) {
  const form = useRef(null);
  const input = useRef(null);
  useLayoutEffect(() => {
    const root = form.current;
    const field = input.current;
    if (chat) return;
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
  }, [form, input, scroll, chat]);
  useLayoutEffect(() => {
    if (chat) return;
    const field = input.current;
    field.style.height = 'auto';
    field.style.height = Math.min(field.scrollHeight + 3, writing ? 320 : 155) + 'px';
    if (field.selectionStart === text.length) field.scrollTop = field.scrollHeight;
  }, [text, writing, chat]);
  return { form, input };
}

export default function PersonalEditor({ draftKey, focus, question, onSubmit, onCancel, onOtherQuestion,
  pastDay, plainDraft, scrollToDialog, scrollRequestId }) {
  const owner = currentUser()?.id;
  const key = threadKey(owner, draftKey);
  const day = draftKey.split(':')[1];
  const depth = useBackDepth();
  const journal = useContext(ChatJournal);
  const [mode, setMode] = useState(() => {
    if (plainDraft) return 'note';
    const params = new URLSearchParams(location.search);
    if (!pastDay && params.get('tab') === 'diary' && params.get('mode') === 'chat') return 'chat';
    if (!pastDay && journal?.openMode && !focus && !question) return journal.openMode;
    return firstMode(readJourney().diaryMode);
  });
  const [chatOpen, setChatOpen] = useState(() => mode === 'chat' && !depth && !pastDay &&
    document.querySelector('.app-main')?.dataset.tab === 'diary');
  useLayoutEffect(() => {
    // Одноразовая ссылка не должна отменять последующий выбор режима.
    const url = new URL(location.href);
    if (!chatOpen || url.searchParams.get('mode') !== 'chat') return;
    url.searchParams.delete('mode');
    window.history.replaceState(window.history.state, '', url);
    setJourney({ diaryMode: 'chat', guideHidden: true });
  }, [chatOpen]);
  const supplied = focus?.question || question;
  const [state, setState] = useState(() => {
    const active = readActive(key, readDraft(owner, draftKey, null, focus));
    if (supplied && !active.outgoing && !active.turns.length) return { ...active, words:initialWords(active.words, supplied) };
    return mode !== 'chat' && active.outgoing ? restoreMessage(active) : active;
  });
  const [preview, showPreview] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [volatile, warn] = useState(false);
  const request = useRef(null);
  const fieldId = useId();
  const writing = mode === 'note' || preview;
  const chat = mode === 'chat' && !preview;
  const preparing = writing && !!storySource(state);
  const text = writing ? (state.prepared ? state.draft : asEntry(state)) : state.words;
  const last = state.turns.at(-1);
  const interview = mode === 'interview';
  const topic = includesQuestion(text, supplied) ? null : supplied;
  const prompt = topic || (interview ? (pastDay ? 'Какой момент того дня хочется разобрать?' : 'О каком моменте дня хочется рассказать?')
    : 'Что у тебя на уме? Я слушаю.');
  const followUp = interview && last?.mode === 'chat' && !last.reply.endsWith('?')
    ? 'Что для тебя сейчас самое важное в этой истории?' : '';
  const review = preview || Boolean(last && writing);

  const { form, input } = useComposer(text, writing, !!(scrollToDialog || scrollRequestId != null || supplied), chat || preparing);
  useLayoutEffect(() => {
    if (chat || (!last && busy !== 'reply')) return;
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
  }, [form, input, last, busy, writing, mode, chat, preparing]);
  useLayoutEffect(() => () => { request.current = null; }, []);

  const change = next => {
    setState(next);
    const content = asEntry(next);
    const saved = saveDraft(owner, draftKey, content);
    if (next.outgoing && request.current) {
      request.current.pending = next;
      if (saved) request.current.before = content;
    }
    const thread = storeActive(key, next);
    warn(!saved || !thread);
    if (!next.outgoing) setError('');
  };
  const update = value => change(edit(state, value, writing));
  const dictation = useDictation(phrase => update(appendDictated(text, phrase)));
  const locked = !!busy || dictation.busy;
  const choose = next => {
    if (locked) return;
    if (state.outgoing && next !== 'chat') change(restoreMessage(state));
    setMode(next);
    setChatOpen(next === 'chat');
    showPreview(false);
    if (!state.outgoing) setError('');
    setJourney({ diaryMode: next, guideHidden: true });
    WebApp.HapticFeedback?.selectionChanged();
  };

  const discard = () => WebApp.showConfirm('Удалить черновик? История чата и записи в дневнике останутся.', ok => {
    if (ok && !request.current) {
      change(resume('', ''));
      showPreview(false);
    }
  });

  const submit = async history => {
    const message = state.outgoing?.words || text;
    if (request.current || locked || !message.trim()) return;
    if (message.length > (writing ? 24000 : 6000)) {
      setError(writing ? 'Сократи запись до 24 000 знаков.' : 'Отправь часть текста, до 6 000 знаков за раз.');
      return;
    }
    const token = { before: readDraft(owner, draftKey, null, focus), pending: state };
    request.current = token;
    const current = () => request.current === token && owner === currentUser()?.id;
    setBusy(writing ? 'save' : 'reply');
    setError('');
    try {
      if (writing) {
        const options = { analyze: false };
        if (focus) options.focus = focus;
        else if (supplied) options.dialogue_question = supplied;
        await onSubmit(text.trim(), options);
        const unsent = state.prepared ? state.words : '';
        if (readDraft(owner, draftKey, null, focus) === token.before) {
          if (unsent) saveDraft(owner, draftKey, unsent);
          else clearDraft(owner, draftKey);
        }
        storeActive(key, null);
        // Следующая запись начинается с чистого листа. История остаётся в «Диалоге».
        if (owner === currentUser()?.id && mode === 'chat') setJourney({ diaryMode: 'note' });
        if (current()) {
          setState(resume('', unsent));
          showPreview(false);
          setChatOpen(false);
        }
        WebApp.HapticFeedback?.notificationOccurred('success');
        return;
      }
      if (chat) change(beginMessage(state, Date.now()));
      const result = await api('/api/diary/conversation', {
        method: 'POST', body: requestFor(token.pending, mode, day, supplied, chat ? history : state.turns),
      });
      if (!current()) return;
      if (readDraft(owner, draftKey, null, focus) !== token.before) {
        setError('Черновик изменился в другой вкладке. Открой дневник заново.');
        return;
      }
      const next = answered(token.pending, mode, result);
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
  const actions = (onCancel || onOtherQuestion) && <div className="dialog-actions">
    {onCancel && <button type="button" disabled={locked} onClick={onCancel}>Позже</button>}
    {onOtherQuestion && <button type="button" disabled={locked} onClick={onOtherQuestion}>К другим вопросам</button>}
  </div>;
  if (preparing) return <div className="quick-entry dialog-editor mode-editor" ref={form}>
    <PrepareStory state={state} change={change} owner={owner} draftKey={draftKey} focus={focus}
      back={() => preview ? showPreview(false) : choose(last.mode)} />
  </div>;
  if (chat) return <div className="quick-entry dialog-editor mode-editor">
    <ModeButtons mode={mode} choose={choose} disabled={locked} />
    <button type="button" className="ui-button ui-button--primary" onClick={() => setChatOpen(true)}>
      <MessageCircle size={20} />{last || state.outgoing ? 'Продолжить диалог' : 'Открыть чат'}
    </button>
    {actions}
    {chatOpen && <DiaryChat day={day} prompt={prompt} state={state} change={change} owner={owner}
      dictation={dictation} pending={busy === 'reply'} error={error} volatile={volatile}
      submit={submit} review={() => showPreview(true)} close={() => {
        if (dictation.busy) dictation.cancel();
        setChatOpen(false);
      }} />}
  </div>;
  const label = writing ? 'Сохранить запись' : 'Ответить';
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
      <small>{state.prepared && !text ? 'Расскажи, что произошло, здесь или в чате.' : 'Проверь и поправь текст перед сохранением.'}</small>
    </div> : writing ? (topic && <label className="mode-topic" htmlFor={fieldId}>{topic}</label>)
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
          aria-label={writing ? 'Текст записи' : 'Твой ответ'}
          rows={writing ? 5 : 2} value={busy === 'reply' ? '' : text}
          disabled={!!busy} readOnly={dictation.busy} onChange={event => update(event.target.value)}
          placeholder={dictation.state === 'recording' ? 'Я слушаю…' : writing ? 'Что хочется запомнить?'
            : 'Твой ответ…'} />
      </div>
    </DictationField>
    {volatile && <p className="ui-secondary" role="status">Черновик доступен до закрытия страницы.</p>}
    {error && <p role="alert" className="mode-error">{error}</p>}
    {review && last && <details className="mode-original">
      <summary>Мои слова</summary>
      {state.turns.map((turn, index) => <p key={index}>{turn.words}</p>)}
    </details>}
    {(last || preview) && <div className="mode-tools">
      <button type="button" className="ui-button ui-button--secondary" disabled={locked}
        onClick={() => review ? (preview ? showPreview(false) : choose(last.mode)) : showPreview(true)}>
        <BookOpen size={18} />{review ? 'К разговору' : 'Собрать запись'}
      </button>
      <button type="button" className="ui-icon-button" disabled={locked} aria-label="Удалить черновик" onClick={discard}>
        <Trash2 size={18} />
      </button>
    </div>}
    {actions}
  </div>;
}
