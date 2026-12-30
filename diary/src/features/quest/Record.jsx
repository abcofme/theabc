import { useEffect, useRef, useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { api } from '../../utils/api';
import Modal from '../../components/Modal';
import heart from '../../assets/reports/my-values.webp';
import moon from '../../assets/intro/topic-rest.webp';
import hearts from '../../assets/intro/topic-relationships.webp';
import mirror from '../../assets/intro/topic-self.webp';
import star from '../../assets/ember/star.webp';
import leaf from '../../assets/icons/leaf.webp';
import friendship from '../../assets/pairs/friendship.webp';
import './quest.css';
import './record.css';

const choices = [['Спокойствие', moon], ['Близость', hearts], ['Забота о себе', mirror], ['Развитие', star],
  ['Свобода', leaf], ['Поддержка', friendship]];
const topics = ['Стресс', 'Сон', 'Усталость', 'Мысли'];

function notify(entry) {
  // Дневник может уже быть открыт под игрой. Обновляем и запись, и профиль.
  window.dispatchEvent(new CustomEvent('diary:priority', { detail: entry }));
  window.dispatchEvent(new Event('diary:changed'));
}

// Отметка относится к записи. Список для выбора запрашиваем только при открытии,
// даже если на экране сразу несколько ответов за день.
export default function ReplyPriority({ entry, concern }) {
  const [open, setOpen] = useState(false);
  const value = entry.journey?.priority?.value;
  const label = value ? 'Изменить приоритет' : 'Отметить приоритет';
  return <>
    <button className="reply-priority" type="button" aria-haspopup="dialog" aria-label={label}
      onClick={() => setOpen(true)}>
      <img src={heart} alt="" width="34" height="34" />
      <span>{value ? 'Мой приоритет · ' + value : label}</span>
      {value && <Pencil size={15} aria-hidden="true" />}
    </button>
    {open && <Mark entryId={entry.id} concern={concern ?? entry.journey?.concern} close={() => setOpen(false)} />}
  </>;
}

function Mark({ entryId, concern, close }) {
  const [row, setRow] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [choice, setChoice] = useState(null);
  const [topic, setTopic] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const value = choice?.text ?? row?.value ?? '';
  const subject = topic ?? (row?.topic || topics[concern] || 'Мой день');
  const isCustom = choice?.custom ?? !choices.some(([name]) => name === value);
  useEffect(() => {
    let active = true;
    api('/api/values?entry_id=' + entryId)
      .then(data => { if (active) setRow(data); })
      .catch(e => {
        if (active) setError(e.status === 404 ? 'Запись удалена. Можно продолжить без отметки.' : 'Не удалось загрузить запись.');
      });
    return () => { active = false; };
  }, [entryId, retry]);

  async function save(clear) {
    if (!row || busy.current || (!clear && (!value.trim() || !subject.trim()))) return;
    busy.current = true;
    setSaving(true);
    setError('');
    let entry;
    try {
      entry = await api('/api/diary/' + entryId + '/priority', { method: 'POST',
        body: { value: clear ? '' : value.trim(), topic: subject.trim(), version: row.version } });
    } catch (e) {
      if (e.status === 409) {
        setRow(null);
        setChoice(null);
        setTopic(null);
        setError('Запись обновилась. Проверь приоритет ещё раз.');
        setRetry(n => n + 1);
      } else {
        setError('Приоритет не сохранился. Попробуй ещё раз.');
      }
      busy.current = false;
      setSaving(false);
      return;
    }
    notify(entry);
    close();
  }

  return <Modal title="Что было важнее всего?" onClose={() => { if (!busy.current) close(); }}>
    <div className="quest q-scene q-mark" onTouchStart={event => event.stopPropagation()}>
    {row ? <>
      <p className="q-copy">Твой выбор войдёт в отчёт «Мои ценности» за этот период.</p>
      <label className="q-subject">
        <span>Ситуация</span>
        <input type="text" maxLength={45} value={subject} disabled={saving} onChange={e => setTopic(e.target.value)} />
        <Pencil size={15} aria-hidden="true" />
      </label>
      <div className="q-priorities" role="group" aria-label="Мой приоритет">
        {choices.map(([name, art]) => <button key={name} type="button" className="q-option"
          disabled={saving} aria-pressed={name === value} onClick={() => setChoice({ text: name, custom: false })}>
          <img src={art} alt="" />
          {name}
          {name === value && <Check size={19} strokeWidth={3} aria-hidden="true" />}
        </button>)}
      </div>
      <input className="q-personal" type="text" value={isCustom ? value : ''} disabled={saving} maxLength={180}
        aria-label="Свой приоритет" placeholder="Свой вариант" onChange={e => setChoice({ text: e.target.value, custom: true })} />
    </> : !error && <p className="q-copy" role="status">Открываю запись…</p>}
    {error && <p role="alert" className="q-copy">{error}</p>}
    {row ? <button className="q-main" type="button" disabled={saving || !value.trim() || !subject.trim()} onClick={() => save(false)}>
      {saving ? 'Сохраняю…' : 'Сохранить приоритет'}
    </button> : error && <button className="q-main" type="button" onClick={() => { setError(''); setRetry(n => n + 1); }}>
      Загрузить ещё раз
    </button>}
    {row?.value && <button className="q-link" type="button" disabled={saving} onClick={() => save(true)}>
      Убрать из отчёта
    </button>}
    </div>
  </Modal>;
}
