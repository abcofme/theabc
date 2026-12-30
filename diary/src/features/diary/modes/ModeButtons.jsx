import { ChevronRight } from 'lucide-react';
import pencil from '../../../assets/icons/pen-line.webp';
import speech from '../../../assets/icons/message-circle.webp';
import './modes.css';

const modes = [
  ['note', 'Запись', 'Написать своими словами', pencil],
  ['chat', 'Диалог', 'ИИ учитывает твои записи и тесты', speech],
];

export default function ModeButtons({ mode, choose, disabled, compact = !!mode }) {
  return <div className={compact ? 'mode-switch' : 'mode-choices'} role="group" aria-label="Режим дневника">
    {modes.map(([id, title, caption, image]) => <button key={id} type="button" className="mode-choice"
      data-mode={id} aria-label={title} aria-pressed={mode ? mode === id : undefined}
      disabled={disabled} onClick={() => choose(id)}>
      <span className="mode-art"><img alt="" src={image} draggable="false" /></span>
      <span>{title}{!compact && <small>{caption}</small>}</span>
      {!compact && <ChevronRight className="mode-chevron" size={20} />}
    </button>)}
  </div>;
}
