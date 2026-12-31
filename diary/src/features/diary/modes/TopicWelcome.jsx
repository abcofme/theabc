import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { currentUser } from '../../../utils/platform';
import { useAppNav } from '../../../navigation/appNav';
import { readDraft } from '../drafts';
import TopicChoice from '../TopicChoice';
import { readActive } from './activeDraft';
import { threadKey } from './conversation';
import { themes } from '../../quest/route';
import ModeButtons from './ModeButtons';
import PersonalEditor from './PersonalEditor';
import './topic-chat.css';

const oldTopics = [
  { id: 'stress', opening: 'Расскажешь, что тебя так напрягает?' },
  { id: 'sleep', opening: 'Что мешает тебе сейчас уснуть?' },
  { id: 'energy', opening: 'Тяжёлый день? Или это уже давно тянется?' },
  { id: 'thoughts', opening: 'Какая мысль всё время возвращается?' },
];

// Черновики, начатые до перехода на выбор ситуации, доступны до их сохранения.
export default function TopicWelcome({ openMode, today, resume, saveTopic, active }) {
  const { openPath } = useAppNav();
  const [index, select] = useState(null);
  const topic = oldTopics[index];
  const owner = currentUser()?.id;
  if (!topic) return <TopicChoice active={active}>
    <strong className="mode-topics">Или начни по-своему</strong>
    <ModeButtons compact choose={openMode} />
    {resume && <button className="q-resume" type="button" onClick={() => openPath('journey')}>
      Продолжить «{themes[resume.concern].title}» <ChevronRight size={16} />
    </button>}
    {oldTopics.map(({ id }, i) => {
      const key = 'topic:' + today + ':' + id;
      const draft = readActive(threadKey(owner, key), readDraft(owner, key));
      return draft.words || draft.outgoing || draft.turns.length ? (
        <button key={id} type="button" className="q-resume" onClick={() => select(i)}>
          Черновик разговора «{themes[i].title}» <ChevronRight size={16} />
        </button>
      ) : null;
    })}
  </TopicChoice>;
  const close = () => select(null);
  return <PersonalEditor topic={{ ...topic, title: themes[index].title }} active={active}
    draftKey={'topic:' + today + ':' + topic.id} onCancel={close}
    onSubmit={async (text, options) => {
      await saveTopic(text, options);
      close();
    }} />;
}
