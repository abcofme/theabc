import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronRight, Copy, MessageCircle, Phone, Plus, Send, Trash2, Users } from 'lucide-react';
import Page from '../../components/Page';
import Spinner from '../../components/Spinner';
import { api } from '../../utils/api';
import { inviteCode, meetingName, meetingTime, requestBooking, stageName, supportLink } from './meetingLinks.js';
import art from '../../assets/intro/topic-relationships.webp';
import './meetings.css';

const base = '/api/cabinet/meetings';
const noop = () => {};

function explain(error) {
  if (!error.status) return 'Нет связи. Проверь интернет и попробуй снова.';
  if (error.status === 422 && error.message?.startsWith('[')) return 'Проверь заполненные поля.';
  return error.status >= 500 ? 'Не удалось сохранить. Попробуй позже.' : error.message;
}

// Не обходим чужие чаты и не опрашиваем сервер, пока вкладка скрыта.
function useData(path, delay, token) {
  const [data, set] = useState(null);
  const [error, warn] = useState('');
  const pending = useRef(null);
  const refresh = useCallback(async () => {
    if (document.hidden) return;
    const current = api(path, token ? { method:'POST', body:{token} } : undefined);
    pending.current = current;
    try {
      const row = await current;
      if (current === pending.current) { set(row); warn(''); }
    } catch (e) {
      if (current === pending.current) {
        if ([403,404,410].includes(e.status)) set(null);
        warn(explain(e));
      }
    }
  }, [path, token]);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const interval = delay && setInterval(refresh, delay);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      pending.current = null;
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [delay, refresh]);
  return { data, error, refresh };
}

function useSubmit() {
  const [error, warn] = useState('');
  const [busy, set] = useState(false);
  const pending = useRef(false);
  const send = async callback => {
    if (pending.current) return;
    pending.current = true;
    set(true);
    warn('');
    try { await callback(); }
    catch (e) { warn(explain(e)); }
    finally { set(false); pending.current = false; }
  };
  return { submit:send, error, busy };
}

function Failure({ error, retry }) {
  return error && <div role="alert" className="support-error">
    {error}
    {retry && <button className="ui-button ui-button--quiet" onClick={retry}>Повторить</button>}
  </div>;
}

function Confirm({ text, action, busy, onYes }) {
  const [asking, ask] = useState(false);
  return asking ? <div className="support-confirm">
    <strong>{text}</strong>
    <div>
      <button className="ui-button ui-button--outline" type="button" disabled={busy} onClick={() => { ask(false); onYes(); }}>Да</button>
      <button className="ui-button ui-button--secondary" type="button" onClick={() => ask(false)}>Нет</button>
    </div>
  </div> : <button className="ui-button ui-button--quiet" type="button" onClick={() => ask(true)} disabled={busy}>{action}</button>;
}

function Announcement({ done, close }) {
  const [kind, choose] = useState('private');
  const { submit, error, busy } = useSubmit();
  const schedule = e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    submit(async () => done(await api(base, { method:'POST', body:{ ...data, kind } })));
  };
  return <Page title="Новая встреча" onBack={close}>
    <form className="ui-stack meetings" onSubmit={schedule}>
      <div className="ui-segmented">
        <button type="button" aria-pressed={kind === 'private'} onClick={() => choose('private')}>Один на один</button>
        <button type="button" aria-pressed={kind === 'group'} onClick={() => choose('group')}>Группа</button>
      </div>
      <p className="ui-secondary">{kind === 'group'
        ? 'Бесплатный групповой коучинг в чате. До 16 участников. Каждый входит после твоего подтверждения.'
        : 'Личная переписка. Ссылка закроется после первой заявки.'}</p>
      <label>Как представить тебя участникам?
        <input required name="host" className="ui-input mt-2" placeholder="Имя или псевдоним" maxLength={48} autoComplete="off" />
      </label>
      <label>Тема встречи
        <input required name="title" className="ui-input mt-2" placeholder="Что обсудим?" maxLength={80} autoComplete="off" />
      </label>
      <label>Когда, по Москве
        <input required name="date" className="ui-input mt-2" type="datetime-local" max="2099-12-31T23:59" />
      </label>
      <p className="ui-muted">Эти данные увидят все, кому ты передашь ссылку. Не указывай сведения о клиентах.</p>
      <Failure error={error} />
      <button className="ui-button ui-button--primary" disabled={busy}><Plus size={19} />Создать приглашение</button>
    </form>
  </Page>;
}

function MeetingHeading({ data }) {
  return <div className="ui-card support-heading">
    <img src={art} width={66} height={66} alt="" />
    <div>
      <small>{data.kind === 'group' ? 'Группа · Бесплатно' : 'Личная встреча'}</small>
      <h3>{data.title}</h3>
      <p>{data.host}</p>
      <strong>{meetingTime(data.date)}</strong>
    </div>
  </div>;
}

function Booking({ token, done, close, meetings, listError }) {
  const preview = useData(base + '/preview', null, token);
  const { submit, busy, error } = useSubmit();
  const [alias, input] = useState('');
  const [consent, check] = useState(false);
  const data = preview.data;
  // Знакомая ссылка ведёт к статусу заявки или чату. Повторно
  // спрашивать согласие у участника этой же встречи не нужно.
  if (data && (data.stage || meetings?.some(row => row.id === data.id))) {
    return <Room id={data.id} close={close} refreshLeads={noop} />;
  }
  if (data && !meetings && !listError) return <Page title="Приглашение" onBack={close}><Spinner /></Page>;
  return <Page title="Приглашение" onBack={close}>
    <div className="meetings ui-stack">
      <Failure error={preview.error} />
      {preview.error && <button className="ui-button ui-button--primary" onClick={close}>Мои встречи</button>}
      {!data && !preview.error && <Spinner />}
      {data && <form className="ui-stack" onSubmit={e => {
        e.preventDefault();
        submit(async () => done(await requestBooking(api, token, alias, consent)));
      }}>
        <MeetingHeading data={data} />
        <p>Проверь, от кого пришла ссылка. Азбука не проверяла квалификацию ведущего.</p>
        <label>Твой псевдоним
          <input required className="ui-input mt-2" autoComplete="off" placeholder="Как к тебе обращаться?"
            maxLength={48} value={alias} onChange={e => input(e.target.value)} />
        </label>
        <label className="booking-consent">
          <input type="checkbox" required checked={consent} onChange={e => check(e.target.checked)} />
          <span>Разрешаю передать ведущему мой псевдоним и заявку на эту встречу.
            {data.kind === 'group' ? ' В группе псевдоним и мои сообщения увидят участники.' : ' Переписку увидим только мы вдвоём.'}</span>
        </label>
        <p className="ui-secondary">Дневник, тесты и отчёты останутся личными. После подтверждения здесь откроется чат.</p>
        <Failure error={error} />
        <button disabled={busy || !alias.trim() || !consent} className="ui-button ui-button--primary"><Check size={18} />Отправить заявку</button>
      </form>}
    </div>
  </Page>;
}

function Invite({ data }) {
  const [copied, message] = useState('');
  const link = supportLink(location.origin, data.token);
  return <div className="ui-card ui-stack">
    <button className="ui-button ui-button--primary" onClick={async () => {
      try { await navigator.clipboard.writeText(link); message('Ссылка скопирована'); }
      catch { message('Выдели и скопируй ссылку ниже'); }
    }}><Copy size={18} />Скопировать ссылку</button>
    {copied && <p role="status">{copied}</p>}
    <input className="ui-input" aria-label="Ссылка на встречу" value={link} readOnly onFocus={e => e.target.select()} />
    <p className="ui-muted">{data.kind === 'private' ? 'Одна заявка по ссылке.' : 'Группа до 16 человек.'} Запись открыта до начала встречи.</p>
  </div>;
}

function Admissions({ data, send, busy }) {
  return <section className="ui-stack">
    <h3>Участники · {data.members.filter(m => m.stage === 'accepted').length}</h3>
    {!data.members.length && <p className="ui-secondary">Заявок пока нет.</p>}
    {data.members.map(person => <div key={person.id} className="ui-card">
      <strong>{person.alias}</strong>
      <p className="ui-secondary">{stageName[person.stage]}</p>
      {person.stage === 'pending' &&
        <button className="ui-button ui-button--primary mt-3" disabled={busy} onClick={() => send('/participants/' + person.id, {accept:true})}>
          Подтвердить запись
        </button>}
      {['pending','accepted'].includes(person.stage) && <Confirm busy={busy}
        action={person.stage === 'pending' ? 'Отклонить заявку' : 'Закрыть доступ'}
        text={'Закрыть чат для ' + person.alias + '?'} onYes={() => send('/participants/' + person.id, {accept:false})} />}
    </div>)}
  </section>;
}

function Chat({ data, send, busy, before, go }) {
  const [text, input] = useState('');
  const [replyError, warn] = useState('');
  const current = useRef(null);
  const latest = data.messages.at(-1)?.sequence;
  const nearEnd = useRef(true);
  useEffect(() => {
    if (current.current && nearEnd.current) current.current.scrollTop = current.current.scrollHeight;
  }, [latest, before]);
  return <section className="ui-stack">
    <h3>{data.kind === 'group' ? 'Групповой чат' : 'Личный чат'}</h3>
    {data.kind === 'group' && <aside className="ui-card support-rules">
      <strong>Закреплено · Правила группы</strong>
      <p>Говори о своём опыте. Советы можно пропустить. Не публикуй личные данные и не выноси чужие истории за пределы группы.</p>
    </aside>}
    {(data.older || before) && <div className="support-history">
      {data.older && <button className="ui-button ui-button--quiet" onClick={() => {
        nearEnd.current = true; go(data.messages[0].sequence);
      }}>Ранее</button>}
      {before && <button className="ui-button ui-button--quiet" onClick={() => { nearEnd.current = true; go(null); }}>К новым</button>}
    </div>}
    {!data.messages.length && <p className="ui-secondary">{before ? 'Более ранних сообщений нет.' : 'Начни разговор.'}</p>}
    {!!data.messages.length && <div className="meeting-thread" role="log" aria-label="Сообщения" ref={current}
      onScroll={e => { nearEnd.current = e.target.scrollHeight - e.target.scrollTop - e.target.clientHeight < 60; }}>
      {data.messages.map(line => <article data-mine={line.mine} className="meeting-bubble" key={line.sequence}>
        <small>{line.host && line.author !== 'Ведущий' && 'Ведущий · '}{line.author} · {new Date(line.sent_at).toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit'})}</small>
        <p>{line.body}</p>
        {(line.mine || data.hosting) && <button type="button" aria-label="Удалить сообщение" disabled={busy}
          onClick={() => { if (window.confirm('Удалить сообщение у всех?')) send('/messages/' + line.sequence, undefined, 'DELETE'); }}>
          <Trash2 size={16} />
        </button>}
      </article>)}
    </div>}
    {!before && <form className="support-compose" onSubmit={e => {
      e.preventDefault();
      warn('');
      if (!text.trim() || busy) return;
      send('/messages', {body:text}, 'POST', () => { input(''); nearEnd.current = true; }, warn);
    }}>
      <textarea className="ui-input" value={text} placeholder="Сообщение" aria-label="Сообщение" rows={2}
        maxLength={1200} required disabled={busy} onChange={e => input(e.target.value)} />
      <button className="ui-button ui-button--primary" type="submit" disabled={!text.trim() || busy} aria-label="Отправить сообщение"><Send size={23} /></button>
    </form>}
    <Failure error={replyError} />
  </section>;
}

function Room({ id, close, refreshLeads }) {
  const [before, go] = useState(null);
  const path = base + '/' + id;
  const { data, error, refresh } = useData(path + (before ? '?before=' + before : ''), 4500);
  const { submit, busy, error:submitError } = useSubmit();
  const send = (suffix, body, method='POST', after=noop, onError) => submit(async () => {
    try {
      await api(path + suffix, {method, body});
      after();
      if (!suffix.startsWith('/messages')) refreshLeads();
      if (suffix === '/close') close();
      else await refresh();
    } catch (e) {
      if (!onError) throw e;
      onError(explain(e));
    }
  });
  const canChat = data?.hosting ? data.members.some(m => m.stage === 'accepted') : data?.stage === 'accepted';
  return <Page title="Встреча" onBack={close}>
    <div className="meetings ui-stack">
      <Failure error={error} retry={refresh} />
      {!data && !error && <Spinner />}
      {data && <>
        <MeetingHeading data={data} />
        {data.hosting ? <>
          {data.token && <Invite data={data} />}
          <Admissions data={data} busy={busy} send={send} />
        </> : <div className="ui-card">
          <strong>{stageName[data.stage]}</strong>
          <p>Твой псевдоним · {data.alias}</p>
          {data.stage === 'pending' && <p className="ui-secondary">Ответ появится здесь. Проверь «Я → Психолог и группы» в этом браузере.</p>}
        </div>}
        <Failure error={submitError} />
        {canChat && <Chat data={data} send={send} busy={busy} before={before} go={go} />}
        {data.hosting ? <Confirm action="Завершить встречу" text="Удалить чат и закрыть запись? Заявки останутся в кабинете."
          onYes={() => send('/close')} busy={busy} /> :
          ['pending','accepted'].includes(data.stage) && <Confirm action="Отменить запись" busy={busy}
            text="Покинуть чат? Отправленные сообщения сохранятся у собеседников." onYes={() => send('/leave')} />}
      </>}
    </div>
  </Page>;
}

function ClientHelp({ choose }) {
  const [link, set] = useState('');
  const [error, warn] = useState('');
  return <>
    <form className="ui-card ui-stack" onSubmit={e => {
      e.preventDefault();
      const token = inviteCode(link.trim(), location.origin);
      if (token) { set(''); warn(''); choose(token); }
      else warn('Проверь ссылку от ведущего.');
    }}>
      <div className="support-heading"><img alt="" src={art} width={66} height={66} />
        <div><h3>Встреча по ссылке</h3><p className="ui-secondary">Личный чат или бесплатная группа</p></div>
      </div>
      <label>Ссылка от ведущего<input className="ui-input mt-2" autoComplete="off" value={link} type="url" required
        onChange={e => set(e.target.value)} placeholder={location.origin + import.meta.env.BASE_URL + '…'} /></label>
      <Failure error={error} />
      <button className="ui-button ui-button--primary" type="submit" disabled={!link.trim()}>Посмотреть встречу</button>
    </form>
    <section className="ui-card ui-stack">
      <h3>Психологическая помощь студентам</h3>
      <p>Линия Минобрнауки России. Круглосуточно, звонок по России бесплатный.</p>
      <a className="ui-button ui-button--secondary" href="tel:+78002225571"><Phone size={20} />8 (800) 222-55-71</a>
      <small className="ui-secondary"><a className="underline" target="_blank" rel="noopener noreferrer"
        href="https://minobrnauki.gov.ru/?page=1">Горячие линии Минобрнауки</a></small>
    </section>
    <section className="ui-card ui-stack">
      <h3>Бесплатные консультации в Москве</h3>
      <p>Справочная Московской службы психологической помощи. Консультации для жителей Москвы бесплатны.</p>
      <a className="ui-button ui-button--secondary" href="tel:+74991730909"><Phone size={20} />8 (499) 173-09-09</a>
      <small className="ui-secondary">Звонок по тарифу оператора. <a className="underline" target="_blank" rel="noopener noreferrer"
        href="https://gbgm.mos.ru/poliklinika/vidy-meditsinskoy-pomoshchi/">Информация городской службы</a></small>
    </section>
  </>;
}

export default function Meetings({ onBack, hosting = false, initialMeeting, refreshLeads = noop }) {
  const [code, choose] = useState(() => hosting ? null : inviteCode(location.href, location.origin));
  const [room, open] = useState(initialMeeting ?? null);
  const [adding, add] = useState(false);
  const { data, error, refresh } = useData(base + (hosting ? '?hosting=true' : ''), room || code || adding ? 0 : 12000);
  const done = data => {
    choose(null); add(false); open(data.id);
    if (hosting) refreshLeads();
  };
  useEffect(() => {
    if (code && inviteCode(location.href, location.origin)) {
      const url = new URL(location.href);
      url.hash = '';
      window.history.replaceState(window.history.state, '', url.href);
    }
  }, [code]);
  // Ссылка может открыть приглашение первым экраном. Одновременно выводим
  // только одну страницу, чтобы список не перекрыл её при запуске.
  if (adding) return <Announcement done={done} close={() => add(false)} />;
  if (code) return <Booking key={code} token={code} meetings={data} listError={error} done={done} close={() => choose(null)} />;
  if (room) return <Room key={room} id={room} close={() => open(null)} refreshLeads={refreshLeads} />;
  return <Page title={hosting ? 'Мои встречи' : 'Психолог и группы'} onBack={onBack}>
    <div className="ui-stack meetings">
      {hosting && <button className="ui-button ui-button--primary" onClick={() => add(true)}><Plus size={21} />Новая встреча</button>}
      <Failure error={error} retry={refresh} />
      {!data && !error && <Spinner />}
      {!!data?.length && <section className="ui-stack">
        <h3>Мои встречи</h3>
        {data.map(row => {
          const Icon = row.kind === 'group' ? Users : MessageCircle;
          return <button className="ui-card meeting-tile" key={row.id} type="button" onClick={() => open(row.id)}>
            <Icon size={28} />
            <span>
              <strong>{row.title}</strong>
              <small>{meetingName(row.kind)} · {row.host}</small>
              <small>{meetingTime(row.date)}</small>
              <b>{hosting ? row.pending ? 'Ждут ответа · ' + row.pending : '' : stageName[row.stage]}</b>
            </span>
            <ChevronRight size={20} />
          </button>;
        })}
      </section>}
      {hosting && data && !data.length && <div className="ui-card support-heading">
        <CalendarDays size={38} /><div><h3>Назначь встречу</h3><p>Передай ссылку и подтверди заявки. После этого откроется чат.</p></div>
      </div>}
      {!hosting && <ClientHelp choose={choose} />}
    </div>
  </Page>;
}
