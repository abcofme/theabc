import { useState } from 'react';
import { Check, ChevronRight, Plus, Trash2 } from '../../components/ClayIcon';
import Page from '../../components/Page';
import ClayText from '../../components/ClayText';
import { useLeads } from './useLeads';
import { alias, groupId, newLead, nextSteps, noteLimit, saveLead, stages, topics } from './standCrm.js';
import '../reports/compat/friends-lab.css';
import './cabinet.css';

function Editor({ initial, existing, close, save, remove }) {
  const [item, set] = useState(initial);
  const [confirm, ask] = useState(false);
  const patch = fields => { ask(false); set({ ...item, ...fields }); };
  const submit = e => { e.preventDefault(); save(item); };
  return <Page title={alias(item.id)} onBack={close}>
    <form className="friends-stack stand-crm" onSubmit={submit}>
      <p className="ui-secondary">Демо · Только вымышленные ситуации, без личных данных.</p>
      <label>Тема
        <select className="ui-input mt-2" value={item.topic} onChange={e => patch({ topic:e.target.value })}>
          {topics.map(topic => <option key={topic}>{topic}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Статус</legend>
        <div className="ui-segmented mt-2">
          {stages.map(stage => <button type="button" key={stage} aria-pressed={item.stage === stage}
            onClick={() => patch({ stage })}>{stage}</button>)}
        </div>
      </fieldset>
      <label>Следующая встреча по Москве
        <input className="ui-input mt-2" type="datetime-local" value={item.date} min="2000-01-01T00:00"
          max="2099-12-31T23:59" onChange={e => patch({ date:e.target.value })} />
      </label>
      <label>Следующий шаг
        <select className="ui-input mt-2" value={item.todo} onChange={e => patch({ todo:e.target.value })}>
          {nextSteps.map(step => <option key={step}>{step}</option>)}
        </select>
      </label>
      <label>Заметка для примера
        <textarea className="ui-input mt-2" rows={3} value={item.note} maxLength={noteLimit} autoComplete="off"
          placeholder="Например, обсудить упражнение" onChange={e => patch({ note:e.target.value })} />
      </label>
      <button className="ui-button ui-button--primary" type="submit"><Check size={18} /> Сохранить заявку</button>
      {existing && (confirm ? <section className="ui-card friends-stack">
        <p>{item.id === groupId ? 'Удалить заявку вместе с демозаписью в группу?' : 'Удалить заявку вместе с заметкой?'}</p>
        <button type="button" className="ui-button ui-button--outline" onClick={remove}>Да, удалить</button>
        <button type="button" className="ui-button ui-button--quiet" onClick={() => ask(false)}>Оставить</button>
      </section> : <button className="ui-button ui-button--quiet" type="button" onClick={() => ask(true)}>
        <Trash2 size={17} /> Удалить заявку
      </button>)}
    </form>
  </Page>;
}

export default function StandCrm({ owner }) {
  const { rows: leads, update, stored } = useLeads(owner);
  const [filter, setFilter] = useState('Все');
  const [selected, select] = useState(null);
  const [message, notify] = useState('');
  const filtered = leads.filter(item => filter === 'Все' || item.stage === filter);
  const edit = item => { select({ item, existing: leads.includes(item) }); notify(''); };
  if (selected?.existing && !leads.some(item => item.id === selected.item.id)) {
    select(null);
    notify('Заявка отменена в другой вкладке.');
  }
  const save = item => {
    update(rows => {
      if (selected.existing && !rows.some(row => row.id === item.id)) return rows;
      return saveLead(rows, selected.existing ? item : { ...item, id: newLead(rows).id });
    });
    if (filter !== 'Все' && filter !== item.stage) setFilter('Все');
    select(null);
    notify('Заявка сохранена');
  };
  const remove = () => {
    update(rows => rows.filter(row => row.id !== selected.item.id));
    select(null);
    notify('Заявка удалена');
  };
  return <main className="app-shell h-full overflow-y-auto bg-rose-950">
    <div className="friends-stack stand-crm px-4 pb-10 pt-5">
      <h1 className="page-title"><ClayText text="Кабинет психолога" /></h1>
      <p className="ui-secondary">Учебный кабинет · Только вымышленные заявки. Данные остаются в этом браузере.</p>
      <button type="button" className="ui-button ui-button--primary" onClick={() => edit(newLead(leads))}>
        <Plus size={18} /> Новая демозаявка
      </button>
      {!stored && <p role="alert">Хранилище недоступно. Изменения видны до закрытия страницы.</p>}
      <p role="status">{stored && message}</p>
      <label>Заявки · {filtered.length}
        <select value={filter} onChange={e => setFilter(e.target.value)} className="ui-input mt-2">
          {['Все', ...stages].map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      {filtered.length === 0 && <p className="ui-card">В этом статусе пока нет заявок.</p>}
      {filtered.map(item => <button type="button" className="ui-card friends-lead" key={item.id} onClick={() => edit(item)}>
        <span>
          <strong>{alias(item.id)}</strong>
          <small className="ui-secondary">{item.stage} · {item.topic}</small>
          {item.date && <small>{item.date.split('T')[0].split('-').reverse().join('.')} · {item.date.slice(11)} мск</small>}
          {item.todo !== nextSteps[0] && <small>{item.todo}</small>}
        </span>
        <ChevronRight size={17} />
      </button>)}
      {selected && <Editor initial={selected.item} existing={selected.existing}
        close={() => select(null)} save={save} remove={remove} />}
    </div>
  </main>;
}
