import { useState } from 'react';
import { RefreshCw, Send } from '../../components/ClayIcon';
import { currentUser } from '../../utils/platform';
import { readTextDraft, saveTextDraft } from './drafts';
import { Question } from './DialogTurns';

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

export default function DialogEditor({ Editor, pastDay, scrollToDialog, ...props }) {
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
