import { useState } from 'react';
import { Start } from '../../quest/Scenes';
import { themes } from '../../quest/route';
import ModeButtons from './ModeButtons';
import PersonalEditor from './PersonalEditor';
import './topic-chat.css';

const topics = [
  { id: 'stress', opening: 'Расскажешь, что тебя так напрягает?' },
  { id: 'sleep', opening: 'Что мешает тебе сейчас уснуть?' },
  { id: 'energy', opening: 'Тяжёлый день? Или это уже давно тянется?' },
  { id: 'thoughts', opening: 'Какая мысль всё время возвращается?' },
];

// Каждая тема продолжает только свой незавершённый разговор за этот день.
// Смена темы оставляет обычный черновик и прежний маршрут нетронутыми.
export default function TopicWelcome({ openMode, today, resume, saveTopic, active }) {
  const [index, select] = useState(null);
  const topic = topics[index];
  if (!topic) return <Start choose={select} chatTopics resume={resume} modes={<ModeButtons compact choose={openMode} />} />;
  const close = () => select(null);
  return <PersonalEditor topic={{ ...topic, title: themes[index].title }} active={active}
    draftKey={'topic:' + today + ':' + topic.id} onCancel={close}
    onSubmit={async (text, options) => {
      await saveTopic(text, options);
      close();
    }} />;
}
