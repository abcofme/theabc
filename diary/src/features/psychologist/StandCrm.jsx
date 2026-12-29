import { useState } from 'react';
import { Check, ChevronRight, Plus, Trash2 } from '../../components/ClayIcon';
import Page from '../../components/Page';
import ClayText from '../../components/ClayText';
import Spinner from '../../components/Spinner';
import Meetings from './Meetings';
import { stageName } from './meetingLinks.js';
import { useLeads } from './useLeads';
import { newLead, nextSteps, noteLimit, stages } from './standCrm.js';
import '../reports/compat/friends-lab.css';
import './cabinet.css';

function Editor({ initial, current, busy, close, save, openMeeting }) {
  const [item, set] = useState(initial);
  const [confirm, ask] = useState(false);
  const [error, warn] = useState('');
  const stale = item.id && current?.revision !== item.revision;
  const patch = fields => { ask(false); warn(''); set({ ...item, ...fields }); };
  async function submit(remove) {
    if (busy || stale) return;
    warn('');
    try {
      await save(item, remove);
    } catch (e) {
      warn(e.status === 422 ? 'Проверь поля заявки и время встречи.'
        : e.status === 409 || e.status === 404 ? e.message
          : 'Не удалось сохранить изменения. Проверь подключение и попробуй ещё раз.');
    }
  }
  return <Page title={initial.id ? 'Заявка' : 'Новая заявка'} onBack={close}>
    <form className="friends-stack stand-crm" onSubmit={e => { e.preventDefault(); submit(false); }}>
      {item.meeting && <button className="ui-button ui-button--secondary" type="button" disabled={busy}
        onClick={() => openMeeting(item.meeting)}>К встрече и чату</button>}
      <label>Имя или псевдоним
        <input className="ui-input mt-2" value={item.name} autoComplete="off" disabled={busy || !!item.meeting} required
          maxLength={80} onChange={e => patch({ name: e.target.value })} />
      </label>
      <label>Тема
        <input className="ui-input mt-2" value={item.topic} autoComplete="off" disabled={busy}
          maxLength={160} onChange={e => patch({ topic: e.target.value })} />
      </label>
      <fieldset disabled={busy}>
        <legend>Статус</legend>
        <div className="ui-segmented mt-2">
          {stages.map(stage => <button type="button" key={stage} aria-pressed={item.stage === stage}
            onClick={() => patch({ stage })}>{stage}</button>)}
        </div>
      </fieldset>
      <label>Следующая встреча по Москве
        <input className="ui-input mt-2" type="datetime-local" value={item.date} min="2000-01-01T00:00"
          max="2099-12-31T23:59" disabled={busy || !!item.meeting} onChange={e => patch({ date: e.target.value })} />
      </label>
      <label>Следующий шаг
        <select className="ui-input mt-2" value={item.todo} disabled={busy} onChange={e => patch({ todo: e.target.value })}>
          <option value="">Не выбран</option>
          {nextSteps.map(step => <option key={step}>{step}</option>)}
          {item.todo && !nextSteps.includes(item.todo) && <option>{item.todo}</option>}
        </select>
      </label>
      <label>Заметка
        <textarea className="ui-input mt-2" rows={3} value={item.note} maxLength={noteLimit} autoComplete="off"
          disabled={busy} onChange={e => patch({ note: e.target.value })} />
      </label>
      {stale ? <>
        <p role="alert">{current ? 'Заявка изменилась в другой вкладке.' : 'Заявка уже удалена.'}</p>
        <button type="button" className="ui-button ui-button--primary" onClick={close}>К списку заявок</button>
      </> : <>
        {error && <p role="alert">{error}</p>}
        <button className="ui-button ui-button--primary" disabled={busy || !item.name.trim()} type="submit">
          <Check size={18} /> Сохранить заявку
        </button>
        {item.id && (confirm ? <section className="ui-card friends-stack">
          <p>Удалить заявку вместе с заметкой?{item.meeting && ' Участник потеряет доступ к чату, его сообщения удалятся.'}</p>
          <button type="button" disabled={busy} className="ui-button ui-button--outline" onClick={() => submit(true)}>Да, удалить</button>
          <button type="button" disabled={busy} className="ui-button ui-button--quiet" onClick={() => ask(false)}>Оставить</button>
        </section> : <button className="ui-button ui-button--quiet" disabled={busy} type="button" onClick={() => ask(true)}>
          <Trash2 size={17} /> Удалить заявку
        </button>)}
      </>}
    </form>
  </Page>;
}

export default function StandCrm({ owner }) {
  const { rows, busy, update, refresh, loadError } = useLeads(owner);
  const [filter, setFilter] = useState('Все');
  const [selected, select] = useState(null);
  const [meetings, showMeetings] = useState(null);
  const [message, notify] = useState('');
  const filtered = (rows ?? []).filter(item => filter === 'Все' || item.stage === filter);
  const edit = item => { select(item); notify(''); };
  const save = async (item, remove) => {
    if (!await update(item, remove)) return;
    if (!remove && filter !== 'Все' && filter !== item.stage) setFilter('Все');
    select(null);
    notify(remove ? 'Заявка удалена' : 'Заявка сохранена');
  };
  return <main className="app-shell h-full overflow-y-auto bg-rose-950">
    <div className="friends-stack stand-crm px-4 pb-10 pt-5">
      <h1 className="page-title"><ClayText text="Кабинет психолога" /></h1>
      <button type="button" className="ui-button ui-button--secondary" onClick={() => showMeetings({})}>
        Встречи и чаты
      </button>
      {meetings && <Meetings hosting initialMeeting={meetings.id} refreshLeads={refresh}
        onBack={() => { showMeetings(null); refresh(); }} />}
      {loadError && <section className="ui-card friends-stack">
        <p role="alert">Не удалось обновить заявки.</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={refresh}>Повторить</button>
      </section>}
      {!rows && !loadError && <Spinner />}
      {rows && <>
        <button type="button" className="ui-button ui-button--primary" onClick={() => edit(newLead())}>
          <Plus size={18} /> Новая заявка
        </button>
        <p role="status">{message}</p>
        <label>Заявки · {filtered.length}
          <select value={filter} onChange={e => setFilter(e.target.value)} className="ui-input mt-2">
            {['Все', ...stages].map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        {!filtered.length && <p className="ui-card">{rows.length ? 'В этом статусе пока нет заявок.' : 'Заявок пока нет.'}</p>}
        {filtered.map(item => <button type="button" className="ui-card friends-lead" key={item.id} onClick={() => edit(item)}>
          <span>
            <strong>{item.name}</strong>
            <small className="ui-secondary">{item.stage}{item.topic && ' · ' + item.topic}</small>
            {item.registration && <small>{item.registration === 'pending' ? 'Подтверди запись' : stageName[item.registration]}</small>}
            {item.date && <small>{item.date.split('T')[0].split('-').reverse().join('.')} · {item.date.slice(11)} мск</small>}
            {item.todo && <small>{item.todo}</small>}
          </span>
          <ChevronRight size={17} />
        </button>)}
        {selected && <Editor initial={selected} current={rows.find(row => row.id === selected.id)}
          openMeeting={id => { select(null); showMeetings({id}); }} busy={busy} close={() => { if (!busy) select(null); }} save={save} />}
      </>}
    </div>
  </main>;
}
