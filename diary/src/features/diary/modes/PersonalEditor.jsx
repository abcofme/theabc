import { lazy, Suspense, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, MessageCircle, Trash2 } from 'lucide-react';
import { useBackDepth, useBackHandler } from '../../../navigation/backStack';
import { currentUser } from '../../../utils/platform';
import { api } from '../../../utils/api';
import { readJourney, setJourney } from '../../path/journey';
import { editorDrafts, separateLegacyDraft, storeActive } from './activeDraft';
import Pondering from '../Pondering';
import DictationField from '../DictationField';
import { appendDictated, useDictation } from '../useDictation';
import { clearDraft, readDraft, saveDraft } from '../drafts';
import { entryHeading, initialWords } from '../questions';
import { answered, asEntry, beginMessage, edit, firstMode, preparedStory, requestFor, resume,
  selectStyle, storySource, threadKey } from './conversation';
import { discussionDraft, profileDraft, testContext } from './chatTests';
import ModeButtons from './ModeButtons';

const WebApp = window.Telegram.WebApp;
const Chat = lazy(() => import('./ChatWithTests'));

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
        ready(profileDraft(state, summary));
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

function useComposer(text, scroll, chat) {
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
    field.style.height = Math.min(field.scrollHeight + 3, 320) + 'px';
    if (field.selectionStart === text.length) field.scrollTop = field.scrollHeight;
  }, [text, chat]);
  return { form, input };
}

export default function PersonalEditor({ draftKey: entryKey, focus, question, onSubmit, onCancel, topic, discussion, active,
  pastDay, plainDraft, scrollToDialog, scrollRequestId, suppressChatOpen }) {
  const owner = currentUser()?.id;
  const day = entryKey.split(':')[1];
  const depth = useBackDepth();
  const guidedChat = !!topic || !!discussion;
  const [mode, setMode] = useState(() => {
    if (guidedChat) return 'chat';
    if (plainDraft) return 'note';
    const params = new URLSearchParams(location.search);
    if (!pastDay && params.get('tab') === 'diary' && params.get('mode') === 'chat') return 'chat';
    return firstMode(readJourney().diaryMode);
  });
  const [chatOpen, setChatOpen] = useState(() => guidedChat || !suppressChatOpen && mode === 'chat' && !depth && !pastDay &&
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
  // Храним оба текста и в памяти на случай, если хранилище недоступно.
  const [drafts, setDrafts] = useState(() => {
    const initial = editorDrafts(owner, entryKey, focus, guidedChat);
    const seed = draft => supplied && draft && !draft.outgoing && !draft.turns.length
      ? { ...draft, words: initialWords(draft.words, supplied) } : draft;
    return { ...initial, note: seed(initial.note), chat: seed(initial.chat) };
  });
  useLayoutEffect(() => {
    if (drafts.legacy) separateLegacyDraft(owner, entryKey, focus);
  }, [owner, entryKey, focus, drafts.legacy]);
  const state = drafts[mode];
  const setState = next => setDrafts(previous => ({ ...previous, [mode]: next }));
  const draftKey = mode === 'chat' ? drafts.chatKey : entryKey;
  const key = threadKey(owner, draftKey);
  const draftFocus = mode === 'note' ? focus : null;
  const [preview, showPreview] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [volatile, warn] = useState(false);
  const request = useRef(null);
  const fieldId = useId();
  const writing = mode === 'note' || preview;
  const chat = !writing;
  const preparing = preview && !!storySource(state);
  const text = writing ? (state.prepared ? state.draft : asEntry(state)) : state.words;
  const last = state.turns.at(-1);
  const [heading] = useState(() => entryHeading(asEntry(drafts.note || state), supplied));
  const prompt = discussion ? (discussion.question ? null : 'Что хочешь спросить о результате?')
    : topic?.opening || (supplied && heading ? heading : 'Что у тебя на уме? Я слушаю.');

  const { form, input } = useComposer(text, !!(scrollToDialog || scrollRequestId != null || supplied), chat || preparing);
  useLayoutEffect(() => {
    if (!preview || preparing) return;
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
  }, [form, input, preview, busy, preparing]);
  useLayoutEffect(() => () => { request.current = null; }, []);

  const change = next => {
    setState(next);
    const content = asEntry(next);
    const saved = saveDraft(owner, draftKey, content);
    if (next.outgoing && request.current) {
      request.current.pending = next;
      if (saved) request.current.before = content;
    }
    const thread = mode !== 'chat' || storeActive(key, next);
    warn(!saved || !thread);
    if (!next.outgoing) setError('');
  };
  const update = value => change(edit(state, value, writing));
  const dictation = useDictation(phrase => update(appendDictated(text, phrase)));
  const locked = !!busy || dictation.busy;
  useBackHandler(guidedChat && active && preview, () => { if (!locked) showPreview(false); }, { keepLayout: true });
  const choose = next => {
    if (locked) return;
    setMode(next);
    setChatOpen(next === 'chat');
    showPreview(false);
    if (mode !== next) setError('');
    setJourney({ diaryMode: next, guideHidden: true });
    WebApp.HapticFeedback?.selectionChanged();
  };

  const discard = () => WebApp.showConfirm('Удалить черновик? История чата и записи в дневнике останутся.', ok => {
    if (ok && !request.current) {
      change(resume('', ''));
      showPreview(false);
    }
  });

  const submit = async (pending = state) => {
    const message = pending.outgoing?.words || text;
    if (request.current || locked || !message.trim()) return;
    if (message.length > (writing ? 24000 : 6000)) {
      setError(writing ? 'Сократи запись до 24 000 знаков.' : 'Отправь часть текста, до 6 000 знаков за раз.');
      return;
    }
    const token = { before: readDraft(owner, draftKey, null, draftFocus), pending: state };
    request.current = token;
    const current = () => request.current === token && owner === currentUser()?.id;
    setBusy(writing ? 'save' : 'reply');
    setError('');
    try {
      if (writing) {
        const options = { analyze: false };
        if (discussion) options.focus = {
          test_id: discussion.testId, progress_id: discussion.progressId, question: discussion.question,
        };
        else if (focus) options.focus = focus;
        else if (supplied) options.dialogue_question = supplied;
        await onSubmit(text.trim(), options);
        const unsent = state.prepared ? state.words : '';
        if (readDraft(owner, draftKey, null, draftFocus) === token.before) {
          if (unsent) saveDraft(owner, draftKey, unsent);
          else clearDraft(owner, draftKey);
          if (mode === 'chat') storeActive(key, null);
        }
        // Следующая запись начинается с чистого листа. История остаётся в «Диалоге».
        if (!guidedChat && owner === currentUser()?.id && mode === 'chat') setJourney({ diaryMode: 'note' });
        if (current()) {
          setState(resume('', unsent));
          showPreview(false);
          setChatOpen(false);
        }
        WebApp.HapticFeedback?.notificationOccurred('success');
        return;
      }
      change(beginMessage(pending, Date.now()));
      const body = requestFor(token.pending, day, supplied, topic || { id: 'diary' });
      const result = await api('/api/diary/conversation/topic', {
        method: 'POST', body: { ...body, ...testContext(token.pending, discussion) },
      });
      if (!current()) return;
      if (readDraft(owner, draftKey, null, draftFocus) !== token.before) {
        setError('Черновик изменился в другой вкладке. Открой дневник заново.');
        return;
      }
      change(answered(token.pending, mode, result));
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
  const actions = onCancel && <div className="dialog-actions">
    <button type="button" disabled={locked} onClick={onCancel}>Позже</button>
  </div>;
  if (preparing) return <div className="quick-entry dialog-editor mode-editor" ref={form}>
    <PrepareStory state={state} change={change} owner={owner} draftKey={draftKey} focus={draftFocus}
      back={() => showPreview(false)} />
  </div>;
  if (chat) return <div className="quick-entry dialog-editor mode-editor">
    {!guidedChat && <ModeButtons mode={mode} choose={choose} disabled={locked} />}
    <button type="button" className="ui-button ui-button--primary" onClick={() => setChatOpen(true)}>
      <MessageCircle size={20} />{last || state.outgoing ? 'Продолжить диалог' : 'Открыть чат'}
    </button>
    {actions}
    {chatOpen && <Suspense fallback={<p role="status">Открываю чат…</p>}>
      <Chat supplied={!!supplied} day={day} prompt={prompt} state={state} change={change} owner={owner} topic={topic} discussion={discussion}
      chooseStyle={style => {
        const next = selectStyle(state, style);
        if (next.outgoing) submit(next);
        else change(next);
      }}
      dictation={dictation} pending={busy === 'reply'} error={error} volatile={volatile}
      submit={() => submit()} sendResult={submit} review={() => {
        const intention = discussionDraft(state, discussion);
        if (intention) change(preparedStory(state, intention));
        showPreview(true);
      }} close={() => {
        if (dictation.busy) dictation.cancel();
        if (guidedChat) return onCancel();
        setChatOpen(false);
      }} /></Suspense>}
  </div>;
  const action = <button type="button" className="ui-button ui-button--primary"
    disabled={locked || !text.trim()} onClick={() => submit()}>
    {busy === 'save' ? 'Сохраняю…' : 'Сохранить запись'}
  </button>;

  return <div className="quick-entry dialog-editor mode-editor" ref={form}>
    {!preview && <ModeButtons mode={mode} choose={choose} disabled={locked} />}
    {preview ? <div className="mode-review">
      <label htmlFor={fieldId}>Запись из переписки</label>
      <small>{state.prepared && !text ? 'Расскажи, что произошло, здесь или в чате.' : 'Проверь и поправь текст перед сохранением.'}</small>
    </div> : heading && <label className="mode-topic" htmlFor={fieldId}>{heading}</label>}
    <DictationField dictation={dictation} disabled={!!busy} action={action}>
      <div className="entry-input">
        <textarea id={fieldId} ref={input} name="text" className="ui-input resize-none"
          aria-label="Текст записи" rows={5} value={text}
          disabled={!!busy} readOnly={dictation.busy} onChange={event => update(event.target.value)}
          placeholder={dictation.state === 'recording' ? 'Я слушаю…' : 'Твоя запись…'} />
      </div>
    </DictationField>
    {volatile && <p className="ui-secondary" role="status">Черновик доступен до закрытия страницы.</p>}
    {error && <p role="alert" className="mode-error">{error}</p>}
    {last && (!discussion || state.turns.some(turn => !turn.choice)) && <details className="mode-original">
      <summary>Мои слова</summary>
      {state.turns.filter(turn => !turn.choice).map((turn, index) => <p key={index}>{turn.words}</p>)}
    </details>}
    {preview && <div className="mode-tools">
      <button type="button" className="ui-button ui-button--secondary" disabled={locked}
        onClick={() => showPreview(false)}>
        <BookOpen size={18} />К разговору
      </button>
      <button type="button" className="ui-icon-button" disabled={locked} aria-label="Удалить черновик" onClick={discard}>
        <Trash2 size={18} />
      </button>
    </div>}
    {actions}
  </div>;
}
