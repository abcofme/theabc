import { useState } from 'react';
import { Send } from '../../components/ClayIcon';
import { Question } from './DialogTurns';
import { entryHeading } from './questions';
import { themes } from '../quest/route';

function GuidedDialog({ Editor, guide, ...props }) {
  const { run, keep, toggle, onNext, onBack } = guide;
  const [stale, setStale] = useState(false);
  const thought = run.stage === 'thought';
  const theme = themes[run.concern];
  const prompt = thought ? theme.prompt : props.focus?.question || props.question || theme.cue;
  const focus = thought || stale ? null : props.focus;
  const dialogue = {
    guide,
    prompt,
    onFocusConflict: () => setStale(true),
    placeholder: thought ? 'Твоя мысль…' : 'Что произошло и как тебе было?',
    scroll: true,
    header: ({ fieldId, dictation, text }) => <EntryQuestion fieldId={fieldId} text={text}
      supplied={prompt} listening={dictation.state === 'recording'} />,
    consent: thought ? <label className="stand-note-consent">
      <input type="checkbox" className="ui-checkbox" checked={keep} onChange={event => toggle(event.target.checked)} />
      Запомнить текст в этой вкладке до записи
    </label> : null,
    controls: ({ locked, canAsk }) => <>
      {thought ? <>
        <button type="button" className="ui-button ui-button--primary stand-unload"
          disabled={locked} onClick={onNext}>
          {guide.note.trim() ? 'Разгрузить голову' : 'Продолжить без текста'}
        </button>
      </> : stale ? <p className="dialog-price" role="alert">Результат теста изменился. Можно сохранить вопрос и текст без связи с тестом.</p>
        : canAsk ? null
        : <p className="dialog-price">Бесплатно. Ответ можно запросить позже.</p>}
      <button type="button" disabled={locked} className="ui-button ui-button--quiet stand-note-back"
        onClick={onBack}>{thought ? 'Другая тема' : 'Назад'}</button>
    </>,
  };
  return <Editor {...props} focus={focus} dialogue={dialogue} quick askBeforeAnalysis={!thought && !stale}
    submitLabel={stale ? 'Без теста' : 'Сохранить в дневник'} />;
}

export default function DialogEditor(props) {
  if (props.guide) {
    const { run } = props.guide;
    if (run.stage === 'thought' || (run.stage === 'record' && !run.entryId)) {
      return <GuidedDialog key={run.runId + ':' + run.stage + ':' + run.concern} {...props} />;
    }
  }
  return <RegularDialog {...props} />;
}

function RegularDialog({ Editor, scrollToDialog, ...props }) {
  const supplied = props.focus?.question || props.question;
  const dialogue = {
    prompt: supplied,
    scroll: scrollToDialog || !!supplied,
    header: ({ fieldId, dictation, text }) => <EntryQuestion fieldId={fieldId} text={text}
      supplied={supplied} listening={dictation.state === 'recording'} />,
  };
  return <Editor {...props} dialogue={dialogue} quick askBeforeAnalysis
    submitLabel={<><Send size={18} /> Отправить</>} />;
}

function EntryQuestion({ fieldId, text, supplied, listening }) {
  // При редактировании подставленного вопроса подпись не меняется.
  const [prompt] = useState(() => entryHeading(text, supplied) || 'Можешь добавить детали.');
  return <Question prompt={prompt} fieldId={fieldId} listening={listening} active />;
}
