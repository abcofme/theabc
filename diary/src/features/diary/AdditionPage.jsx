import { useId, useLayoutEffect, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import Page from '../../components/Page';
import { Calendar, Check, ChevronDown, ChevronUp, PenLine } from '../../components/ClayIcon';
import DictationField from './DictationField';
import { additionContext, additionSpace } from './addition';
import './addition.css';

function Original({ entry }) {
  const { original, previous } = additionContext(entry);
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  const copy = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    if (expanded) return;
    const blocks = [...copy.current.querySelectorAll('p')];
    const measure = () => {
      // В свёрнутом виде показываем начало записи и то, что дописали последним.
      if (blocks[1]) blocks[1].scrollTop = blocks[1].scrollHeight;
      setLong(blocks.some(node => node.scrollHeight > node.clientHeight + 1));
    };
    const observer = new ResizeObserver(measure);
    blocks.forEach(node => observer.observe(node));
    measure();
    return () => observer.disconnect();
  }, [original, previous, expanded]);

  return <section className="addition-source" aria-label="Исходная запись">
    <div className="addition-source__head">
      <Calendar size={21} />
      <strong>Запись за <time dateTime={entry.date}>{format(parseISO(entry.date), 'd MMM', { locale: ru })}</time></strong>
      {long && <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
        {expanded ? <>Свернуть <ChevronUp size={15}/></> : <>Целиком <ChevronDown size={15}/></>}
      </button>}
    </div>
    <div id={id} className="addition-source__copy" ref={copy} data-expanded={expanded}>
      <p>{original}</p>
      {previous && <div className="addition-source__previous">
        <strong>Добавлено позже</strong>
        <p>{previous}</p>
      </div>}
    </div>
  </section>;
}

// На телефоне экранная клавиатура может перекрывать часть страницы, не меняя CSS-высоту окна.
function useEditorViewport(ref) {
  useLayoutEffect(() => {
    const overlay = ref.current.closest('.app-overlay');
    const viewport = window.visualViewport;
    if (!viewport) return;
    function fit() {
      if (viewport.scale !== 1) return;
      overlay.style.setProperty('--addition-top', viewport.offsetTop + 'px');
      overlay.style.setProperty('--addition-height', viewport.height + 'px');
    }
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [ref]);
}

export default function AdditionPage({ entry, pending, canAnswer, cost, text, saved, changeText, fieldRef,
  dictation, sending, submit, onClose }) {
  const fieldId = useId();
  const panel = useRef(null);
  useEditorViewport(panel);
  const remaining = additionSpace(entry.addition, text);
  const blocked = !!sending || dictation.busy;
  const disabled = blocked || pending || !text.trim() || remaining < 0;
  function close() {
    if (sending) return;
    const warning = dictation.busy ? 'Прервать диктовку и выйти?' : !saved && text
      ? 'Не получилось сохранить черновик. Выйти и потерять текст?' : '';
    if (warning) window.Telegram.WebApp.showConfirm(warning, yes => { if (yes) onClose(); });
    else onClose();
  }
  const action = <button type="button" className="ui-button ui-button--primary"
    disabled={disabled} onClick={() => submit(false)}>
    {sending === 'save' ? 'Сохраняю…' : 'Сохранить'}
  </button>;

  return <Page title="Дополнить запись" onBack={close}>
    <div className="addition-page" ref={panel}>
      <Original entry={entry} />
      <div className="addition-compose ui-card quick-entry">
        <label htmlFor={fieldId}><PenLine size={21} /> Что хочешь добавить?</label>
        <DictationField dictation={dictation} disabled={!!sending} action={action}>
          <div className="entry-input">
            <textarea id={fieldId} className="ui-input" ref={fieldRef} value={text}
              rows={3} disabled={!!sending} readOnly={dictation.busy}
              placeholder="Что произошло потом? Что сейчас изменилось?"
              onChange={event => changeText(event.target.value)} />
          </div>
        </DictationField>
        {pending && <p className="ui-secondary" role="status">Можешь писать сейчас. Сохранить получится, когда дневник ответит.</p>}
        {remaining < 0 && <p className="ui-secondary" role="alert">Сократи дополнение на {Math.abs(remaining)} симв.</p>}
        {canAnswer && <button type="button" className="ui-button ui-button--secondary"
          disabled={disabled} onClick={() => submit(true)}>
          {sending === 'answer' ? 'Отправляю…' : <span>Сохранить с ответом{cost && <span className="whitespace-nowrap">{cost}</span>}</span>}
        </button>}
        <div className="addition-close">
          <span role="status">{!!text && !sending && (saved
            ? <><Check size={16}/> Черновик на устройстве</> : 'Черновик не сохранился')}</span>
          <button type="button" disabled={blocked} onClick={close}>{text ? 'Закрыть' : 'Отмена'}</button>
        </div>
      </div>
    </div>
  </Page>;
}
