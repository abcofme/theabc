import { useState } from 'react';
import { TOPICS } from './memory';

export function PlanEditor({ topic, initial, replacing, conclusion, onSave, onCancel }) {
  const [text, setText] = useState(initial || topic.action);
  return (
    <>
      {conclusion && <p className="memory-note"><strong>Из отчёта</strong><br />{conclusion}</p>}
      <label className="memory-field">
        Что попробуешь в следующий раз?
        <textarea className="ui-input" rows={3} maxLength={240} value={text}
          placeholder="Напиши свой вариант" onChange={event => setText(event.target.value)} />
      </label>
      <p className="ui-muted">Можно изменить пример. План останется на этом устройстве.</p>
      {replacing && <p>Если сохранить, новый план заменит план по теме «{replacing}».</p>}
      <button type="button" className="ui-button ui-button--primary" disabled={!text.trim()}
        onClick={() => onSave(text.trim())}>{replacing ? 'Заменить план' : 'Хочу попробовать'}</button>
      <button type="button" className="memory-link" onClick={onCancel}>Пропустить</button>
    </>
  );
}

export function PlanCheck({ goal, entry, onSave, onSkip, onCancel }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(entry, text.trim());
    } catch (err) {
      setError(err.message || 'Не удалось сохранить итог. Попробуй ещё раз.');
      setBusy(false);
    }
  };
  return (
    <>
      <p className="memory-note">{goal.text}</p>
      <label className="memory-field">
        {TOPICS[goal.topic].followUp}
        <textarea className="ui-input" rows={3} value={text} disabled={busy} maxLength={600}
          placeholder="Что произошло на этот раз?" onChange={event => setText(event.target.value)} />
      </label>
      <p className="ui-muted">Итог дополнит эту запись и войдёт в будущие отчёты за этот период. Бесплатно, без повторного разбора.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="ui-button ui-button--primary" disabled={busy || !text.trim()} onClick={save}>
        {busy ? 'Сохраняю…' : 'Добавить итог к записи'}
      </button>
      <div className="memory-actions">
        <button type="button" className="memory-link" disabled={busy} onClick={onSkip}>Уже в записи</button>
        <button type="button" className="memory-link" disabled={busy} onClick={onCancel}>Назад</button>
      </div>
    </>
  );
}
