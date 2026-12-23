import './reply-pause.css';

export default function ReplyPause({ scene = 'sail' }) {
  return (
    <div className="reply-pause" role="status">
      <div className={`pause-scene pause-${scene}`} aria-hidden="true">
        {scene === 'cabin' && <span className="pause-smoke" />}
      </div>
      <p>Дневник готовит ответ. Можно вернуться позже.</p>
    </div>
  );
}
