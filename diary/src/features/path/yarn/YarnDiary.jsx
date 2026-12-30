import { useState } from 'react';
import Modal from '../../../components/Modal';

export function OwnWords({ event, initial, close, accept }) {
  const title = event ? 'Своими словами' : 'Своя мысль';
  const [value, setValue] = useState(initial);
  return <Modal title={title} onClose={close} footer={
    <button className="ui-button ui-button--primary" type="button" disabled={!value.trim()}
      onClick={() => accept(value.trim())}>{event ? 'Добавить событие' : 'Добавить мысль'}</button>
  }>
    <textarea className="ui-input" aria-label={title} placeholder={event ? 'Что произошло?' : 'Что тогда пришло в голову?'}
      rows={4} maxLength={1000} value={value} onChange={event => setValue(event.target.value)} />
  </Modal>;
}
