import { useState } from 'react';
import Modal from '../../../components/Modal';
import DictationField from '../../diary/DictationField';
import { appendDictated, useDictation } from '../../diary/useDictation';

export default function Words({ title, initial, accept, close }) {
  const [value,setValue]=useState(initial);
  const voice=useDictation(text=>setValue(prev=>appendDictated(prev,text).slice(0,2000)));
  return <Modal title={title} onClose={close} footer={
    <button className="ui-button ui-button--primary" type="button" disabled={!value.trim() || voice.busy}
      onClick={()=>accept(value)}>Готово</button>
  }>
    <DictationField dictation={voice}>
      <textarea className="ui-input" aria-label="Своими словами" rows={4} value={value}
        readOnly={voice.busy} maxLength={2000} placeholder="Напиши или надиктуй свою фразу"
        onChange={event=>setValue(event.target.value)} />
    </DictationField>
  </Modal>;
}
