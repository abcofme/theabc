import { ChevronRight } from 'lucide-react';
import pencil from '../../../assets/icons/pen-line.webp';
import speech from '../../../assets/icons/message-circle.webp';
import mic from '../../../assets/icons/mic.webp';
import './modes.css';

const modes = [
  ['note', 'Запись', 'Сохранить без ответа', pencil],
  ['chat', 'Диалог', 'Поговорить с ИИ', speech],
  ['interview', 'Интервью', 'ИИ задаёт по одному вопросу', mic],
];

export default function ModeButtons({ mode, choose, disabled }) {
  return <div className={mode ? 'mode-switch' : 'mode-choices'} role="group" aria-label="Режим дневника">
    {modes.map(([id, title, caption, image]) => <button key={id} type="button" className="mode-choice"
      data-mode={id} aria-label={title} aria-pressed={mode ? mode === id : undefined}
      disabled={disabled} onClick={() => choose(id)}>
      <span className="mode-art"><img alt="" src={image} draggable="false" /></span>
      <span>{title}{!mode && <small>{caption}</small>}</span>
      {!mode && <ChevronRight className="mode-chevron" size={20} />}
    </button>)}
  </div>;
}
