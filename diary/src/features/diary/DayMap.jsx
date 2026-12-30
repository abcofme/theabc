import { useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { ChevronDown, ChevronRight, Footprints, Heart, NotebookPen, Plus, Search, Sparkles, X } from 'lucide-react';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { drawCard, standDeck, standFirst } from './weekCards';
import { dayOverview, daySections, matchesDayRow } from './dayOverview';
import { readFavorite, saveFavorite } from './dayStars';
import DayStage from './DayStage';
import camera from '../../assets/pairs/memories.webp';
import work from '../../assets/intro/topic-work.webp';
import sleep from '../../assets/intro/topic-rest.webp';
import house from '../../assets/pairs/future.webp';
import friends from '../../assets/pairs/friendship.webp';
import walk from '../../assets/pairs/adventures.webp';
import rest from '../../assets/pairs/everyday.webp';
import care from '../../assets/pairs/care.webp';
import dreams from '../../assets/pairs/dreams.webp';
import talk from '../../assets/bonuses/report_effective_reactions.webp';
import send from '../../assets/icons/send.webp';
import study from '../../assets/navigation/diary-clay.webp';
import choice from '../../assets/intro/topic-self.webp';
import './day-map.css';

const art = new Map(Object.entries({
  Работа:work, Сон:sleep, Отдых:rest, Семья:house, Друзья:friends, Прогулка:walk, Усталость:dreams,
  Помощь:care, Просьба:care, Спор:talk, Разговор:talk, Переписка:send, Учёба:study, Выбор:choice,
}));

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

function Moment({ row, main, onMark, onEntry, target }) {
  const [expanded,show] = useState(false);
  const summary = row.event || row.reaction || row.addition || row.note || row.steps[0]?.step || 'Открыть запись';
  return <article className="day-moment" ref={main ? target : null} data-main={main}>
    <button className="day-read" type="button" aria-expanded={expanded} onClick={()=>show(!expanded)}>
      <span>{summary}</span>
      {row.priority && <small>Важно · {row.priority}</small>}
      <ChevronDown size={16} aria-hidden="true"/>
    </button>
    <button type="button" className="day-like" aria-pressed={main}
      aria-label={main ? 'Снять отметку «Главное»' : 'Выбрать главным моментом'}
      aria-description={summary} onClick={()=>onMark(main ? null : row.id)}>
      <Heart size={28} strokeWidth={2.2} aria-hidden="true"/>
    </button>
    {expanded && <div className="day-more">
      {row.event && row.reaction && <p>{row.reaction}</p>}
      {(row.event || row.reaction) && row.addition && <p><b>Добавлено позже</b>{row.addition}</p>}
      {(row.event || row.reaction || row.addition) && row.note && <p><b>Заметка</b>{row.note}</p>}
      {row.steps.map(({step,outcome},i)=><p key={i}>
        <b><Footprints size={15}/>Мой шаг</b>{step}{outcome && <span>{outcome}</span>}
      </p>)}
      <button type="button" onClick={()=>onEntry(row.entry)}>
        <NotebookPen size={17}/>К записи<ChevronRight size={17}/>
      </button>
    </div>}
  </article>;
}

export default function DayMap(props) {
  const owner = currentUser()?.id;
  return <MapScreen {...props} key={owner+'-'+props.day} owner={owner} />;
}

function MapScreen({ day, owner, entries, onEntry, onClose, onWrite, onPrompt }) {
  const { rows, sections } = useMemo(()=>{
    const overview = dayOverview(entries,day);
    return { rows:overview.rows, sections:daySections(overview) };
  },[entries,day]);
  const [favorite,select] = useState(()=>readFavorite(owner,day,rows.map(row=>row.id)));
  const [temporary,warn] = useState(false);
  const [response,cheer] = useState(0);
  const [query,search] = useState(null);
  const target = useRef(null);
  const chosen = sections.find(section=>section.items.some(row=>row.id===favorite));
  const visible = query ? sections.map(section=>({
    ...section, items:section.items.filter(row=>matchesDayRow(row,query)),
  })).filter(section=>section.items.length) : sections;
  function mark(id) {
    select(id);
    warn(!saveFavorite(owner,day,id));
    if (id) {
      cheer(n=>n+1);
      window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    }
  }

  return <Page title="Карта дня" onBack={onClose}>
    <div className="day-map">
      <DayStage response={response}/>
      <div className="day-binding">
        <div className="day-paper">
          <div className="day-rings" aria-hidden="true"><i/><i/><i/><i/></div>
          <header className="day-heading" data-search={rows.length>6}>
            <h2>Карта дня</h2>
            <time dateTime={day}>{format(parseISO(day),'d MMMM',{locale:ru})}</time>
            {(rows.length>6 || query!==null) && <button type="button" aria-label={query===null ? 'Найти запись':'Закрыть поиск'}
              onClick={()=>search(query===null ? '' : null)}>{query===null ? <Search size={20}/> : <X size={21}/>}</button>}
          </header>
          {query!==null && <input className="day-search" type="search" autoFocus aria-label="Поиск по записям"
            placeholder="Найти в записях" value={query} onChange={e=>search(e.target.value)}/>}
          {!rows.length ? <p className="day-empty">Что запомнилось за день?</p>
            : !visible.length ? <p className="day-empty">Ничего не нашлось</p> :
              !query && (chosen ?
                <button type="button" className="day-hint day-marked" onClick={()=>target.current?.scrollIntoView({block:'center'})}>
                  <Heart size={16} fill="currentColor"/><span>Главное за день{chosen.topic && ' · '+chosen.topic}</span>
                  <ChevronDown size={16}/>
                </button> :
                <p className="day-hint">Отметь сердцем главный момент</p>)}
          {temporary && <small role="alert">Отметка сохранится только до закрытия карты.</small>}
          {visible.map(({topic,items})=><section className="day-chapter" key={topic}>
            <img src={art.get(topic) || camera} alt="" draggable="false" width="56" height="56"/>
            <div>
              <h3>{topic || (sections.length===1 ? 'Мой день' : 'Другие моменты')}</h3>
              {items.map(row=><Moment key={row.id} row={row} main={row.id===favorite}
                onMark={mark} onEntry={onEntry} target={target}/>)}
            </div>
          </section>)}
          <button type="button" className="day-write" onClick={onWrite}>
            <Plus size={21} strokeWidth={3}/>{rows.length ? 'Добавить запись' : 'Сделать запись'}
          </button>
          {onPrompt && <Prompt rows={rows} day={day} onPrompt={onPrompt}/>}
        </div>
      </div>
    </div>
  </Page>;
}
