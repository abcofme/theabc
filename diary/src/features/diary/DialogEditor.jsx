import { useState } from 'react';
import { RefreshCw, Send } from '../../components/ClayIcon';
import { currentUser } from '../../utils/platform';
import { readTextDraft, saveTextDraft } from './drafts';
import { Question } from './DialogTurns';
import { themes } from '../quest/route';

const today = [
  'Что сегодня запомнилось?',
  'Что тебя сегодня удивило?',
  'Что сейчас не выходит из головы?',
  'В какой момент тебе стало легче?',
  'Что сегодня получилось по-твоему?',
  'О чём тебе хочется рассказать, пока не забылись детали?',
];
const past = [
  'Что тебе запомнилось в тот день?',
  'Какой разговор из того дня вспоминается первым?',
  'Когда в тот день у тебя поменялось настроение?',
  'Что в тот день получилось по-твоему?',
];

function GuidedDialog({ Editor, guide, ...props }) {
  const { run, keep, toggle, onNext, onBack } = guide;
  const [before, mark] = useState(run.before);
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
    header: ({ fieldId, dictation }) => <Question prompt={prompt} fieldId={fieldId}
      listening={dictation.state === 'recording'} active />,
    consent: thought ? <label className="stand-note-consent">
      <input type="checkbox" className="ui-checkbox" checked={keep} onChange={event => toggle(event.target.checked)} />
      Запомнить текст в этой вкладке до записи
    </label> : null,
    controls: ({ locked, canAsk }) => <>
      {thought ? <>
        <fieldset className="stand-tension" disabled={locked}>
          <legend>Какое сейчас напряжение?</legend>
          <div>{[1, 2, 3, 4, 5].map(level =>
            <button type="button" className="clay-raised-sm" key={level} aria-pressed={before === level}
              onClick={() => mark(level)}>{level}</button>)}</div>
          <span><small>Спокойно</small><small>Сильное</small></span>
        </fieldset>
        <button type="button" className="ui-button ui-button--primary stand-unload"
          disabled={locked || !before} onClick={() => onNext({ before })}>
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
  if (import.meta.env.BASE_URL === '/test/' && props.guide) {
    const { run } = props.guide;
    if (run.stage === 'thought' || (run.stage === 'record' && !run.entryId)) {
      return <GuidedDialog key={run.runId + ':' + run.stage + ':' + run.concern} {...props} />;
    }
  }
  return <RegularDialog {...props} />;
}

function RegularDialog({ Editor, pastDay, scrollToDialog, ...props }) {
  const prompts = pastDay ? past : today;
  const owner = currentUser()?.id || 'current';
  const key = 'dialog:' + props.draftKey;
  const [index, setIndex] = useState(() => Number(readTextDraft(owner, key)) || 0);
  const supplied = props.focus?.question || props.question;
  const prompt = supplied || prompts[index] || prompts[0];
  const next = (index + 1) % prompts.length;
  const advance = () => {
    setIndex(next);
    saveTextDraft(owner, key, String(next));
  };
  const dialogue = {
    prompt,
    scroll: scrollToDialog || !!supplied,
    header: ({ fieldId, locked, dictation }) => <Question prompt={prompt} fieldId={fieldId}
      listening={dictation.state === 'recording'} active>
      {!supplied && <button type="button" disabled={locked} onClick={advance}>
        <RefreshCw size={14} /> Другой вопрос
      </button>}
    </Question>,
  };
  const submit = async (...args) => {
    await props.onSubmit(...args);
    if (!supplied) saveTextDraft(owner, key, String(next));
  };
  return <Editor {...props} dialogue={dialogue} quick askBeforeAnalysis onSubmit={submit}
    submitLabel={<><Send size={18} /> Отправить</>} />;
}
