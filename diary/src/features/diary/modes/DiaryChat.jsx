import { Fragment, useContext, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpen, Check, Cloud, Ellipsis, Heart, History, Leaf, Mic, Moon,
  Pencil, RotateCw, Send, Sparkles, Sun, Trash2, X } from 'lucide-react';
import { useBackHandler } from '../../../navigation/backStack';
import welcome from '../../../assets/intro/diary-welcome.webp';
import waving from '../../../assets/intro/diary-welcome-motion.webp';
import thinking from '../../../assets/intro/diary-thinking-motion.webp';
import JournalHeader from '../JournalHeader';
import { ChatJournal } from './ChatJournal';
import useChatHistory from './useChatHistory';
import { restoreMessage } from './conversation';
import './chat.css';

const clock = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const pastDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });

function Wallpaper() {
  return <svg className="chat-paper" aria-hidden="true" width="100%" height="100%">
    <pattern id="diary-print" width="228" height="218" patternUnits="userSpaceOnUse">
      <g strokeWidth="1.6">
        <Leaf x="13" y="12" size={29} /><Sparkles x="89" y="49" size={20} />
        <Sun x="163" y="11" size={35} /><Heart x="33" y="98" size={24} />
        <Send x="119" y="103" size={33} /><Cloud x="179" y="159" size={35} />
        <Moon x="60" y="166" size={31} /><Sparkles x="199" y="81" size={17} />
        <circle cx="18" cy="176" r="3" /><circle cx="123" cy="17" r="3" />
      </g>
    </pattern>
    <rect width="100%" height="100%" fill="url(#diary-print)" />
  </svg>;
}

function Bubble({ mine, at, children }) {
  return <div className={mine ? 'chat-bubble chat-mine' : 'chat-bubble'}>
    <span className="sr-only">{mine ? 'Я. ' : 'Дневник. '}</span>{children}
    {Number.isFinite(at) && <time>{clock.format(at)}</time>}
  </div>;
}

function Cover({ close }) {
  const journal = useContext(ChatJournal);
  if (!journal) return null;
  return <div className="diary-today chat-cover" data-journal>
    <JournalHeader {...journal} onCalendar={() => { close(); journal.onCalendar(); }}
      onSelect={key => { close(); journal.onSelect(key); }} />
  </div>;
}

function Messages({ history, turns, outgoing, prompt, pending, day, topic, testCard, welcomePanel }) {
  const box = useRef(null);
  const pinned = useRef(true);
  const { archive, more, status, older, reload } = history;
  const [showArchive, setShowArchive] = useState(false);
  const expanded = showArchive && (archive.length > 0 || more);
  const divider = useRef(null);
  const anchor = useRef(null);
  const previous = () => {
    const log = box.current;
    anchor.current = log.scrollHeight - log.scrollTop;
    older();
  };
  const stamp = time => {
    const value = new Date(time || day + 'T12:00:00');
    return (value.getFullYear() === new Date().getFullYear() ? date : pastDate).format(value);
  };
  useLayoutEffect(() => {
    const log = box.current;
    const fit = () => {
      if (pinned.current) log.scrollTop = log.querySelector('.chat-welcome') ? 0 : log.scrollHeight;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(log);
    fit();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const log = box.current;
    // Отправка возвращает вниз. Входящий ответ не прерывает чтение старых реплик.
    if (anchor.current !== null && status !== 'paging') {
      log.scrollTop = log.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (pending || pinned.current) log.scrollTop = log.querySelector('.chat-welcome') ? 0 : log.scrollHeight;
  }, [turns, pending, status]);
  useLayoutEffect(() => {
    if (expanded) divider.current?.scrollIntoView({ block: 'end' });
  }, [expanded]);
  const check = () => {
    const log = box.current;
    pinned.current = log.scrollHeight - log.clientHeight - log.scrollTop < 55;
    log.dataset.away = String(!pinned.current);
  };
  const renderTurns = (items, opening) => items.map(({ id, words, reply, sentAt, repliedAt, test, discussId }, index) => <Fragment key={id || 'draft-' + index}>
    {(!index || stamp(sentAt || repliedAt) !== stamp(items[index - 1].sentAt || items[index - 1].repliedAt)) &&
      <div className="chat-day">{stamp(sentAt || repliedAt)}</div>}
    {!index && opening && <Bubble>{opening}</Bubble>}
    {discussId ? <div className="chat-day">{words}</div> : <Bubble mine at={sentAt}>{words}</Bubble>}
    <Bubble at={repliedAt}>{reply}</Bubble>
    {test && testCard?.(test, index === items.length - 1)}
  </Fragment>);
  return <div className="chat-stream">
    <div className="chat-log" ref={box} onScroll={check} role="log" aria-label="Разговор с дневником" tabIndex={0}>
      {status === 'loading' ? <div className="chat-day" role="status">Загружаю переписку…</div>
        : status === 'failed' ? <button className="chat-day" type="button" onClick={reload}>Загрузить историю ещё раз</button>
          : expanded && more && <button className="chat-day" type="button" disabled={status === 'paging'} onClick={previous}>
            {status === 'paging' ? 'Загружаю…' : status === 'page-error' ? 'Повторить загрузку' : 'Показать ранние сообщения'}
          </button>}
      {expanded && renderTurns(archive)}
      {(archive.length > 0 || more) && <button type="button" ref={divider} className="chat-day chat-archive"
        aria-expanded={expanded} onClick={() => setShowArchive(!expanded)}>
        <History size={17} />{expanded ? 'Скрыть прошлые сообщения' : 'Прошлые сообщения'}
      </button>}
      {expanded && <div className="chat-day">Новая запись</div>}
      {!turns.length && (welcomePanel ? !outgoing && welcomePanel(history) : prompt && <Bubble>{prompt}</Bubble>)}
      {renderTurns(turns, topic && prompt)}
      {outgoing && (outgoing.discussId ? <div className="chat-day">{outgoing.words}</div>
        : <Bubble mine at={outgoing.sentAt}>{outgoing.words}</Bubble>)}
      {pending && <div className="chat-bubble chat-typing" role="status">
        <span className="sr-only">Дневник печатает</span><i /><i /><i />
      </div>}
    </div>
    <button type="button" className="chat-latest" aria-label="К последнему сообщению"
      onClick={() => { box.current.scrollTop = box.current.scrollHeight; }}><ArrowDown size={20} /></button>
  </div>;
}

function ChatInput({ state, change, dictation, pending, submit, error, volatile, history, topic, discussion, chooseStyle, welcomePanel }) {
  const field = useRef(null);
  const { supported, access, busy, seconds, meterRef, start, stop, cancel } = dictation;
  const { words, outgoing } = state;
  const waiting = ['loading', 'failed'].includes(history.status);
  const ready = !waiting && !busy && !outgoing && words.trim().length > 0;
  const update = value => change({ ...state, words: value });
  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    const fit = () => {
      input.style.height = 'auto';
      input.style.height = input.scrollHeight + 'px';
      if (input.selectionStart === words.length) input.scrollTop = input.scrollHeight;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [words, busy]);
  const send = () => {
    if (!ready) return;
    field.current.focus({ preventScroll: true });
    submit();
  };
  const keydown = event => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    send();
  };
  return <footer className="chat-footer">
    {volatile && <small role="status">Черновик доступен до закрытия страницы.</small>}
    {(error || dictation.error || (outgoing && !pending && !waiting)) && <div className="chat-error" role="alert">
      {error || dictation.error || 'Отправка прервалась. Повтори сообщение или измени его.'}
      {outgoing && !pending && <div>
        <button type="button" disabled={waiting} onClick={submit}><RotateCw size={16} />Повторить</button>
        <button type="button" onClick={() => {
          change(restoreMessage(state));
          field.current.focus();
        }}><Pencil size={16} />{outgoing.choice ? 'Отменить' : 'Изменить'}</button>
      </div>}
    </div>}
    {topic && !busy && !error && <>
      {!words && !outgoing && state.style === 'listen' && <p className="topic-hint" role="status">Я рядом. Без советов и вопросов.</p>}
      {!words && !outgoing && state.style === 'solve' && !state.turns.length &&
        <p className="topic-hint" role="status">Расскажи, что случилось. Поищем выход вместе.</p>}
      <div className="topic-options" role="group" aria-label="Как тебя поддержать">
        <button type="button" aria-pressed={state.style === 'listen'} disabled={waiting || !!outgoing}
          onClick={() => chooseStyle('listen')}>
          {state.style === 'listen' ? <Check size={17} /> : <Heart size={17} />}Просто выговориться
        </button>
        <button type="button" aria-pressed={state.style === 'solve'} disabled={waiting || !!outgoing}
          onClick={() => chooseStyle('solve')}>
          {state.style === 'solve' ? <Check size={17} /> : <Sparkles size={17} />}Найти решение
        </button>
      </div>
    </>}
    {welcomePanel && !!state.turns.length && state.style === 'listen' && !outgoing && !busy &&
      <button type="button" className="chat-listening" aria-label="Завершить режим «Просто выговориться»"
        onClick={() => chooseStyle('listen')}>Просто слушаю <X size={16} /></button>}
    {!welcomePanel && !topic && !discussion && !waiting && !state.turns.length && !words && !outgoing && !busy && !error && <div className="chat-starters">
      {['Просто выслушай', 'Нужен совет'].map(text => <button key={text} type="button"
        onClick={() => { update(text + '. '); field.current.focus(); }}>{text}</button>)}
    </div>}
    {busy ? <div className="chat-recorder">
      <button type="button" aria-label="Отменить диктовку" onClick={cancel}><X /></button>
      {dictation.state === 'recording' ? <>
        <span role="status">Запись {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
        <button type="button" onClick={stop} ref={meterRef} className="dictation-button dictation-button--recording">
          <Check size={18} />Готово
        </button>
      </> : <span role="status">{dictation.state === 'starting' ? 'Включаю микрофон…' : 'Распознаю…'}</span>}
    </div> : <div className="chat-composer">
      <div className="chat-field">
        <textarea aria-label="Сообщение дневнику" ref={field} rows={1} placeholder={discussion && !state.turns.length && !outgoing ? "Твой вопрос…" : "Сообщение…"}
          enterKeyHint="send" value={words} onKeyDown={keydown} onChange={event => update(event.target.value)} />
        {supported && access !== 'locked' &&
          <button type="button" disabled={!!outgoing} onClick={start} aria-label="Надиктовать"><Mic size={22} /></button>}
      </div>
      <button type="button" disabled={!ready} aria-label="Отправить" className="chat-send"
        onPointerDown={event => event.preventDefault()} onClick={send}><ArrowUp size={26} strokeWidth={3} /></button>
    </div>}
  </footer>;
}

function ChatMenu({ state, close, locked, history }) {
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async () => {
    setRemoving(true);
    try {
      await history.clear();
      close();
    } catch { setFailed(true); setRemoving(false); }
  };
  const [confirm, setConfirm] = useState(false);
  return <>
    <button type="button" className="chat-dismiss" aria-label="Закрыть меню" onClick={close} />
    <div className="chat-options">
      {confirm ? <>
        <p>Удалить переписку и черновик? Сохранённые записи останутся.</p>
        {failed && <small role="alert">Не удалось очистить чат. Попробуй ещё раз.</small>}
        <button type="button" disabled={removing} onClick={remove}>Удалить</button>
        <button type="button" disabled={removing} onClick={close}>Отмена</button>
      </> : <>
        <p>В диалоге я учитываю твои записи и результаты тестов.</p>
        <small>После сохранения начинаем новую запись. Переписка остаётся в профиле. Чтобы вернуться к прошлой теме, напиши «Помнишь…».</small>
        {(history.archive.length > 0 || state.turns.length > 0 || state.words || state.outgoing) && <button type="button" disabled={locked}
          onClick={() => setConfirm(true)}><Trash2 size={18} />Очистить чат</button>}
      </>}
    </div>
  </>;
}

export default function DiaryChat({ state, prompt, day, review, close, owner, topic, testCard, ...props }) {
  const modal = useRef(null);
  const [menu, setMenu] = useState(false);
  const { change, pending, dictation, discussion } = props;
  const guidedChat = topic || discussion || props.welcomePanel;
  const history = useChatHistory(owner, state, change, pending);
  const back = () => menu ? setMenu(false) : close();
  useBackHandler(true, back);
  useLayoutEffect(() => {
    const dialog = modal.current;
    const viewport = window.visualViewport;
    const fit = () => {
      dialog.style.top = (viewport?.offsetTop || 0) + 'px';
      dialog.style.height = (viewport?.height || innerHeight) + 'px';
    };
    fit();
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    window.addEventListener('resize', fit);
    return () => {
      dialog.close();
      viewport?.removeEventListener('resize', fit);
      viewport?.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, []);
  return createPortal(<dialog ref={modal} className="app-overlay diary-chat" aria-label="Диалог с дневником"
    onCancel={event => { event.preventDefault(); back(); }}>
    <Wallpaper />
    <div className="chat-frame">
      <Cover close={close} />
      <header className="chat-header">
        <button type="button" aria-label="Назад в дневник" onClick={close}><ArrowLeft size={23} /></button>
        <picture>
          <source media="(prefers-reduced-motion: no-preference)" srcSet={pending ? thinking : waving} />
          <img alt="" src={welcome} draggable="false" width={46} height={46} />
        </picture>
        <div className="chat-name">{topic?.title || 'Дневник'}
          <small>{pending ? 'печатает…' : discussion?.title || 'Чат с ИИ'}</small>
        </div>
        {(state.turns.length > 0 || (state.outgoing && !pending)) && <button type="button"
          aria-label={guidedChat ? 'Записать в дневник' : 'Собрать запись'} className={guidedChat ? 'chat-review topic-save' : 'chat-review'}
          disabled={pending || dictation.busy} onClick={() => {
            if (state.outgoing) change(restoreMessage(state));
            review();
          }}><BookOpen size={17} />{guidedChat ? 'Записать в дневник' : 'В запись'}</button>}
        <button type="button" aria-label="Настройки чата" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Ellipsis />
        </button>
      </header>
      <Messages history={history} turns={state.turns} outgoing={state.outgoing} day={day} pending={pending} prompt={prompt} topic={topic} testCard={testCard} welcomePanel={props.welcomePanel} />
      <ChatInput state={state} {...props} history={history} topic={topic} />
      {menu && <ChatMenu history={history} state={state} locked={!!state.outgoing || dictation.busy}
        close={() => setMenu(false)} />}
    </div>
  </dialog>, document.body);
}
