import { useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronRight, RotateCcw } from 'lucide-react';
import Modal from '../../components/Modal';
import Page from '../../components/Page';
import BlockPlay from '../path/night/BlockPlay';
import { newBoard } from '../path/night/blocks';
import AddToEntry from './EntryAddition';
import { groupArt } from './groupArt';
import '../path/night/night.css';
import './day-sort.css';

const labels = [...groupArt.keys()];
const art = [...groupArt.values()];
const question = { title:'Куда эту запись?', choices:labels.map(label => [label]), grouping:true };

function words(row) {
  return [row.event, row.reaction, row.addition, row.note].filter(Boolean).join('\n\n') ||
    row.steps[0]?.step || 'Запись без текста';
}

export default function DaySort({ rows, initial, save, close }) {
  const [groups, setGroups] = useState(initial);
  const [board, setBoard] = useState(newBoard);
  const [panel, setPanel] = useState(null);
  const [editing, edit] = useState(null);
  const [error, failed] = useState(false);
  const root = useRef(null);
  const row = rows.find(item => !groups.has(item.id));
  const current = editing ? rows.find(item => item.id === editing) : row;
  const assigned = rows.filter(item => groups.has(item.id));
  const changed = groups !== initial && assigned.length > 0;
  const leave = () => changed ? setPanel('leave') : close();
  const dismiss = () => { setPanel(null); edit(null); };

  useLayoutEffect(() => {
    root.current?.closest('.overflow-y-auto')?.scrollTo(0, 0);
  }, [row?.id]);

  function choose(index) {
    if (!current || !labels[index]) return;
    setGroups(previous => new Map(previous).set(current.id, labels[index]));
    dismiss();
    failed(false);
  }
  function finish(reset = false) {
    const next = new Map();
    if (!reset) for (const item of assigned) next.set(item.id, groups.get(item.id));
    if (!save(next)) {
      dismiss();
      failed(true);
    }
  }

  return <Page title="Перед сном" onBack={leave}>
    <section className="bedtime day-sort" ref={root} data-blocks={!!row}>
      {row ? <>
        <button type="button" className="sort-current" onClick={() => setPanel('read')} aria-label="Прочитать запись целиком">
          <BookOpen size={22} />
          <span>{words(row)}</span><ChevronRight size={20}/>
        </button>
        <BlockPlay board={board} setBoard={setBoard} count={rows.length}
          collected={assigned.map(item => groupArt.get(groups.get(item.id)))}
          question={question} art={art} onAnswer={choose}>
          <div className="sort-actions">
            <button type="button" onClick={() => setPanel('pick')}>Выбрать без игры</button>
            {assigned.length > 0 && <button type="button" onClick={() => finish()}>Сохранить на карте</button>}
          </div>
        </BlockPlay>
      </> : <>
        <h2>Группы дня</h2>
        <p>Нажми на запись, чтобы сменить группу.</p>
        {labels.map(label => {
          const items = assigned.filter(item => groups.get(item.id) === label);
          return items.length > 0 && <section key={label} className="sort-group">
            <h3><img src={groupArt.get(label)} alt=""/>{label}</h3>
            {items.map(item => <button key={item.id} type="button" onClick={() => { edit(item.id); setPanel('pick'); }}>
              <span>{words(item)}</span><ChevronRight size={18}/>
            </button>)}
          </section>;
        })}
        <button type="button" className="sleep-gold" onClick={() => finish()}>Сохранить на карте</button>
        <p>Группы останутся в этом браузере. Тексты записей не изменятся.</p>
        <button type="button" className="sleep-link" onClick={() => { setBoard(newBoard()); setGroups(new Map()); }}>
          <RotateCcw size={17}/> Сыграть заново
        </button>
        {initial.size > 0 && <button type="button" className="sleep-link" onClick={() => setPanel('reset')}>Вернуть группировку по темам</button>}
      </>}
      {error && <p role="alert">Браузер не сохранил группы. Попробуй ещё раз.</p>}
      {panel === 'read' && row && <Modal title="Моя запись" onClose={dismiss}>
        <p className="whitespace-pre-wrap break-words">{words(row)}</p>
        <AddToEntry entry={row.entry} />
      </Modal>}
      {panel === 'pick' && current && <Modal title={question.title} onClose={dismiss}>
        <p className="sort-text">{words(current)}</p>
        <AddToEntry entry={current.entry} />
        <div className="sort-pick">
          {labels.map((label, index) => <button type="button" key={label}
            aria-pressed={groups.get(current.id)===label} onClick={() => choose(index)}>
            <img src={art[index]} alt=""/>{label}
          </button>)}
        </div>
      </Modal>}
      {panel === 'leave' && <Modal title="Сохранить группы?" onClose={dismiss}>
        <div className="ui-stack">
          <p>Выбор сохранится на карте в этом браузере.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => finish()}>Сохранить на карте</button>
          <button type="button" className="ui-button ui-button--quiet" onClick={close}>Выйти без сохранения</button>
        </div>
      </Modal>}
      {panel === 'reset' && <Modal title="Вернуть темы?" onClose={dismiss}>
        <div className="ui-stack">
          <p>Группы из игры исчезнут с карты. Записи и главный момент останутся.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => finish(true)}>Вернуть темы</button>
          <button type="button" className="ui-button ui-button--quiet" onClick={dismiss}>Отмена</button>
        </div>
      </Modal>}
    </section>
  </Page>;
}
