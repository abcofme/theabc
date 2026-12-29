import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Pencil } from 'lucide-react';
import { api } from '../../utils/api';
import { appendDictated, useDictation } from '../diary/useDictation';
import DictationField from '../diary/DictationField';
import { ideas } from '../path/observations';
import { recordBody, saveRecord } from './record';
import diary from '../../assets/intro/diary-curious.webp';
import heart from '../../assets/reports/my-values.webp';
import moon from '../../assets/intro/topic-rest.webp';
import hearts from '../../assets/intro/topic-relationships.webp';
import mirror from '../../assets/intro/topic-self.webp';
import star from '../../assets/ember/star.webp';
import './record.css';

const choices = [['Спокойствие', moon], ['Близость', hearts], ['Забота о себе', mirror], ['Развитие', star]];
const topics = ['Стресс', 'Сон', 'Усталость', 'Мысли'];

function notify(entry) {
  // Дневник может уже быть открыт под игрой. Обновляем и запись, и профиль.
  window.dispatchEvent(new CustomEvent('diary:priority', { detail: entry }));
  window.dispatchEvent(new Event('diary:changed'));
}

function Write({ note, focus, concern, today, action, onNote, onBack, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const busy = useRef(false);
  const field = useRef(null);
  const question = focus?.question || ideas[concern]?.[0] || 'Что сейчас на уме?';
  const dictation = useDictation(text => {
    onNote(appendDictated(note, text));
    requestAnimationFrame(() => {
      if (field.current) field.current.scrollTop = field.current.scrollHeight;
    });
  });
  async function save() {
    if (busy.current || dictation.busy || !note.trim()) return;
    busy.current = true;
    setSaving(true);
    setError('');
    let entry;
    try {
      const body = recordBody({ today, note, focus: stale ? null : focus, question });
      entry = await saveRecord(api, body);
    } catch (e) {
      if (focus && !stale && e.status === 409) {
        setStale(true);
        setError('Результат теста изменился. Можно оставить вопрос и текст без связи с тестом.');
      } else {
        setError(e.status === 413 ? e.message : 'Не удалось сохранить. Текст остался здесь. Попробуй ещё раз.');
      }
      busy.current = false;
      setSaving(false);
      return;
    }
    notify(entry);
    onSaved(entry.id);
  }
  return <div className="q-scene q-write">
    <img className="q-art" src={diary} alt="" />
    <h2 className="q-title"><label htmlFor="quest-note">{question}</label></h2>
    {action && <p className="q-copy">Твой шаг · {action}</p>}
    <div className="q-paper">
      <DictationField dictation={dictation} disabled={saving}>
        <textarea id="quest-note" ref={field} rows={4} value={note} onChange={e => onNote(e.target.value)}
          disabled={saving} readOnly={dictation.busy} placeholder={dictation.state === 'recording' ? 'Я слушаю…' : 'Можно одной фразой…'} />
      </DictationField>
    </div>
    {error && <p className="q-copy" role="alert">{error}</p>}
    <button type="button" className="q-main" disabled={saving || dictation.busy || !note.trim()} onClick={save}>
      {saving ? 'Сохраняю…' : stale ? 'Сохранить без теста' : 'Сохранить в дневник'}
    </button>
    <p className="q-copy q-record-hint">Бесплатно. Ответ можно запросить позже в дневнике.</p>
    <button type="button" className="q-link" disabled={saving || dictation.busy} onClick={onBack}>
      <ArrowLeft size={17} /> Назад
    </button>
  </div>;
}

function Mark({ entryId, concern, onDone }) {
  const [row, setRow] = useState(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [choice, setChoice] = useState(null);
  const [topic, setTopic] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const scene = useRef(null);
  const value = choice?.text ?? row?.value ?? '';
  const subject = topic ?? (row?.topic || topics[concern] || 'Мой день');
  const isCustom = choice?.custom ?? !choices.some(([name]) => name === value);
  useLayoutEffect(() => {
    scene.current.closest('.quest')?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    let active = true;
    api('/api/values?entry_id=' + entryId)
      .then(data => { if (active) setRow(data); })
      .catch(e => {
        if (active) setError(e.status === 404 ? 'Запись удалена. Можно продолжить без отметки.' : 'Не удалось загрузить запись.');
      });
    return () => { active = false; };
  }, [entryId, retry]);

  async function save() {
    if (!row || busy.current || !value.trim() || !subject.trim()) return;
    busy.current = true;
    setSaving(true);
    setError('');
    let entry;
    try {
      entry = await api('/api/diary/' + entryId + '/priority', { method: 'POST',
        body: { value: value.trim(), topic: subject.trim(), version: row.version } });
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
    onDone({ priority: entry.journey.priority.value, topic: entry.journey.priority.topic });
  }

  return <div className="q-scene q-mark" ref={scene}>
    <img className="q-art" src={heart} alt="" />
    <h2 className="q-title">Что было важнее всего?</h2>
    {row ? <>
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
    {row ? <button className="q-main" type="button" disabled={saving || !value.trim() || !subject.trim()} onClick={save}>
      {saving ? 'Сохраняю…' : 'В отчёт «Мои ценности»'}
    </button> : error && <button className="q-main" type="button" onClick={() => { setError(''); setRetry(n => n + 1); }}>
      Загрузить ещё раз
    </button>}
    <button className="q-link" type="button" disabled={saving} onClick={() => onDone({ priority: '', topic: '' })}>
      Пропустить
    </button>
  </div>;
}

export default function Record(props) {
  return props.entryId ? <Mark key={props.entryId} {...props} /> : <Write {...props} />;
}
