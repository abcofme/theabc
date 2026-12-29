import { useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ArrowLeft, ChevronRight, Crown, Footprints, Heart, NotebookPen, Plus, Search, Sparkles, X } from 'lucide-react';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useBackHandler } from '../../navigation/backStack';
import { currentUser } from '../../utils/platform';
import { drawCard, standDeck, standFirst } from './weekCards';
import { entriesLabel } from './reportWeek';
import { dayOverview, matchesDayRow } from './dayOverview';
import { cleanStars, changeStar, readStars, saveStars } from './dayStars';
import DaySky, { batchSize, StarToken } from './DaySky';
import ember from '../../assets/ember/idle.webp';
import happy from '../../assets/ember/joy.webp';
import still from '../../assets/ember/still.webp';
import './day-map.css';

function Flame({ celebrate = false }) {
  return <picture aria-hidden="true">
    <source media="(prefers-reduced-motion: reduce)" srcSet={still}/>
    <img alt="" src={celebrate ? happy : ember} width="66" height="66" draggable="false"/>
  </picture>;
}

function Prompt({ rows, day, onPrompt }) {
  const { profile } = useProfile();
  const [history, setHistory] = useState([]);
  const deck = useMemo(() => {
    const choices = standDeck(rows.map(row => row.entry), profile, day);
    const first = standFirst(choices, day);
    const unique = new Map([[first.question, first]]);
    for (const item of choices) {
      if (!unique.has(item.question)) unique.set(item.question, item);
    }
    return [...unique.values()];
  }, [rows, profile, day]);
  const card = deck.find(item => item.id === history.at(-1)) ?? deck[0];
  const another = () => setHistory(drawCard(deck, history.length ? history : [card.id], card));
  return <details className="day-ask">
    <summary><Sparkles size={18}/>Вопрос для дневника</summary>
    <p aria-live="polite">{card.question}</p>
    <div>
      {deck.length > 1 && <button type="button" className="ui-button ui-button--secondary" onClick={another}>Другой вопрос</button>}
      <button type="button" className="ui-button ui-button--primary" onClick={() => onPrompt({
        tab:'diary', date:day, compose:true, card:card.id, question:card.question, focus:card.focus,
      })}>Ответить</button>
    </div>
  </details>;
}

function Step({ item }) {
  return <span className="moment-step"><Footprints size={18}/><span>{item.step}
    {item.outcome && <b>{item.outcome}</b>}</span></span>;
}

function Note({ row, number, main, toggle, back, follow, next }) {
  return <article className="moment-note">
    <div className="moment-head">
      <button type="button" onClick={back}><ArrowLeft size={17}/> Все записи</button>
      <b>{main ? 'Главный момент' : 'Запись '+number}</b>
    </div>
    <div className="moment-content">
      {!!row.topics.length && <h3>{row.topics.join(' · ')}</h3>}
      <p>{row.event}</p>
      {row.reaction && <p>{row.reaction}</p>}
      {row.addition && <><h4>Добавлено позже</h4><p>{row.addition}</p></>}
      {row.note && <><h4>Заметка</h4><p>{row.note}</p></>}
      {row.priority && <span className="moment-priority"><Heart size={16}/>Мой приоритет · {row.priority}</span>}
      {row.steps.map((item,i) => <Step key={i} item={item}/>)}
    </div>
    <button type="button" className="moment-crown" aria-pressed={main} onClick={toggle}>
      <Crown size={20}/>{main ? 'Снять отметку «Главное»' : 'Выбрать главным моментом'}
    </button>
    <div className="moment-go">
      <button type="button" onClick={follow}><NotebookPen size={18}/>К записи</button>
      {next && <button type="button" onClick={next}>Дальше <ChevronRight size={18}/></button>}
    </div>
  </article>;
}

function Summary({ data, seen, favorite, open, search, setSearch, group, selectGroup, view, setView }) {
  const { rows, topics, steps, priorities } = data;
  const [allTopics, expand] = useState(false);
  const tabs = [['events','События']];
  if (priorities.length) tabs.push(['priorities','Приоритеты']);
  if (steps.length) tabs.push(['steps','Шаги']);
  const mode = tabs.some(([id]) => id === view) ? view : 'events';
  const active = topics.find(({label})=>label===group);
  const choices = !allTopics && topics.length>4
    ? topics.filter((topic,index) => index<3 || topic===active) : topics;
  const show = rows.filter(row => (!active || active.entryIds.includes(row.id)) && matchesDayRow(row,search));
  return <section className="day-summary">
    {tabs.length>1 && <div className="day-modes">
      {tabs.map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} onClick={()=>setView(id)}>{label}</button>)}
    </div>}
    {mode==='events' && <>
      {topics.length>0 && <div className="day-themes" role="group" aria-label="Темы записей">
        <button type="button" onClick={()=>selectGroup('')} aria-pressed={!active}>Все <b>{rows.length}</b></button>
        {choices.map(({label,entryIds}) => <button key={label} type="button" aria-pressed={label===group}
          onClick={()=>selectGroup(group===label?'':label)}>{label} <b>{entryIds.length}</b></button>)}
        {topics.length>4 && <button type="button" aria-expanded={allTopics} onClick={()=>expand(!allTopics)}>
          {allTopics ? 'Свернуть' : 'Ещё темы'}
        </button>}
      </div>}
      {(rows.length>batchSize || search) && <label className="day-search">
        <Search size={17}/><input aria-label="Поиск по записям" placeholder="Найти в записях" value={search}
          onChange={event=>setSearch(event.target.value)} />
        {search && <button type="button" aria-label="Очистить поиск" onClick={()=>setSearch('')}><X size={18}/></button>}
      </label>}
      {!show.length && <p>Совпадений нет.</p>}
      {show.map(row=><button type="button" className="day-event" key={row.id} onClick={()=>open(row.id)}>
        <StarToken number={row.number} lit={seen.has(row.id)} main={favorite===row.id}/>
        <span>
          <b>{favorite===row.id ? 'Главный момент' : row.topics.join(' · ') || 'Запись '+row.number}</b>
          <span>{row.event || row.reaction || row.addition}</span>
          {row.priority && <small><Heart size={14}/>{row.priority}</small>}
          {row.addition && <small>Есть дополнение</small>}
        </span>
        <ChevronRight size={18} />
      </button>)}
    </>}
    {mode==='priorities' && priorities.map(({label,entryIds})=>
      <section className="day-choices" key={label}>
        <h3><Heart size={18}/>{label}</h3>
        {entryIds.map(id=>{
          const row = rows.find(item=>item.id===id);
          return <button type="button" className="day-event" key={id} onClick={()=>open(id)}>
            <StarToken number={row.number} lit={seen.has(id)} main={favorite===id}/>
            <span><span>{row.event || row.reaction}</span></span><ChevronRight size={18}/>
          </button>;
        })}
      </section>)}
    {mode==='steps' && steps.map((item,i)=><button type="button" className="day-task" key={i} onClick={()=>open(item.entryId)}>
      <Step item={item}/><ChevronRight size={18}/></button>)}
  </section>;
}

export default function DayMap(props) {
  const owner = currentUser()?.id;
  return <MapScreen {...props} key={owner+'-'+props.day} owner={owner} />;
}

function MapScreen({ day, owner, entries, onEntry, onClose, onWrite, onPrompt }) {
  const data = useMemo(() => {
    const overview = dayOverview(entries,day);
    return {...overview,rows:overview.rows.map((row,i)=>({...row,number:i+1}))};
  }, [day, entries]);
  const { rows, topics } = data;
  const ids = rows.map(row=>row.id);
  const [memory, setMemory] = useState(()=>readStars(owner,day,ids));
  const [temporary, setTemporary] = useState(false);
  const [active, select] = useState(null);
  const [group, selectGroup] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState('events');
  const [batch, setBatch] = useState(0);
  const root = useRef(null);
  const before = useRef(0);
  const progress = cleanStars(memory,ids);
  const seen = new Set(progress.seen);
  const favorite = rows.find(row=>row.id===progress.favorite);
  const current = rows.find(row=>row.id===active);
  const remaining = rows.filter(row=>!seen.has(row.id));
  const complete = rows.length>0 && !remaining.length;
  const page = Math.max(0, Math.min(batch, Math.ceil(rows.length/batchSize)-1));
  const repeated = topics.find(item=>item.entryIds.length>1);
  const related = !current && view==='events' ? topics.find(topic=>topic.label===group) : null;
  function filterTopic(label) {
    selectGroup(label);
    setSearch('');
    setView('events');
    const topic = topics.find(item=>item.label===label);
    if (topic) {
      const first = ids.indexOf(topic.entryIds[0]);
      setBatch(Math.floor(first/batchSize));
      scroll(0);
    }
  }
  function scroll(top) {
    requestAnimationFrame(()=>root.current?.closest('.overflow-y-auto')?.scrollTo({top}));
  }
  function back() {
    select(null);
    scroll(before.current);
  }
  useBackHandler(!!current, back);
  function mark(id,action) {
    const next = changeStar(progress,id,action);
    setMemory(next);
    setTemporary(!saveStars(owner,day,next));
    const haptic = window.Telegram?.WebApp?.HapticFeedback;
    if (action==='favorite' || (remaining.length===1 && !seen.has(id))) haptic?.notificationOccurred?.('success');
    else haptic?.selectionChanged?.();
  }
  function open(id) {
    const index = ids.indexOf(id);
    if (index<0) return;
    if (!current) before.current = root.current.closest('.overflow-y-auto')?.scrollTop || 0;
    setBatch(Math.floor(index/batchSize));
    select(id);
    mark(id,'see');
    scroll(0);
  }
  function changePage(next) {
    setBatch(next);
    select(null);
    scroll(0);
  }
  const header = complete ? (rows.length === 1 ? 'Звезда зажглась!' : 'Созвездие собрано!')
    : rows.length === 1 ? 'Зажги первую звезду' : 'Зажги звёзды дня';
  const hint = complete ? (favorite ? 'Главный момент выбран' : 'Выбери главный момент дня')
    : 'Коснись звезды, чтобы вспомнить запись';
  const next = remaining.find(row => row.number>current?.number) || remaining[0];
  return <Page title="Карта дня" onBack={onClose}>
    <div className="day-map" ref={root}>
      <header className="day-map-date">
        <time dateTime={day}>{format(parseISO(day),'d MMMM, EEEE',{locale:ru})}</time>
        {!!rows.length && <b>{entriesLabel(rows.length)}</b>}
      </header>
      <DaySky rows={rows} page={page} activeId={active} changePage={changePage} seen={seen} favorite={progress.favorite}
        complete={complete} open={open} related={related}>
        <div className="day-empty"><Flame/><b>Здесь появятся твои звёзды</b></div>
      </DaySky>
      {!rows.length ? <p className="day-empty-copy">Каждая запись за этот день станет звездой.</p> : <>
        <div className="day-guide" role="status">
          <Flame celebrate={complete}/>
          {related ? <div>
            <b>{related.label} · {entriesLabel(related.entryIds.length)}</b>
            <button type="button" onClick={()=>filterTopic('')}>Показать весь день <X size={15}/></button>
          </div> : <div><b>{header}</b><span>{hint}</span></div>}
        </div>
        {temporary && <small role="alert">Браузер не смог сохранить отметки. Они видны, пока карта открыта.</small>}
        {current ? <Note key={current.id} row={current} number={current.number} main={favorite===current}
          toggle={()=>mark(current.id,'favorite')} back={back} follow={()=>onEntry(current.entry)} next={next && (()=>open(next.id))}/>
          : <>
            {favorite && !related && !search && view==='events' && <button type="button" className="day-winner" onClick={()=>open(favorite.id)}>
              <Crown size={24}/><span><b>Главный момент</b><span>{favorite.event || favorite.reaction}</span></span><ChevronRight size={18}/>
            </button>}
            {repeated && !related && !search && view==='events' &&
              <button className="day-repeat" type="button" onClick={()=>filterTopic(repeated.label)}>
              <Sparkles size={17}/> «{repeated.label}» объединяет {entriesLabel(repeated.entryIds.length)}
            </button>}
            <Summary data={data} seen={seen} favorite={progress.favorite} open={open} search={search}
              setSearch={setSearch} group={group} selectGroup={filterTopic} view={view} setView={setView}/>
          </>}
      </>}
      {!current && <>
        <button type="button" className="ui-button ui-button--primary" onClick={onWrite}>
          <Plus size={19}/>{rows.length ? 'Добавить запись' : 'Сделать запись'}
        </button>
        {onPrompt && <Prompt rows={rows} day={day} onPrompt={onPrompt}/>}
      </>}
    </div>
  </Page>;
}
