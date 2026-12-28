import ClayText from './ClayText';
import { ArrowRight, LoaderCircle } from './ClayIcon';
import './progress-banner.css';

// Счётчик и кнопка занимают нижнюю правую четверть. При заполнении круг замыкается.
const arc = 75;

export default function ProgressBanner({ title, label, passed, total, onClick, disabled, loading, children }) {
  return (
    <button type="button" disabled={disabled} className="progress-banner"
      onClick={onClick}>
      <span className="progress-banner__progress" aria-hidden="true">
        {total > 0 && <svg className="progress-banner__ring" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="57" />
          {passed > 0 && (
            <circle cx="60" cy="60" r="57" pathLength="100"
              strokeDasharray={passed < total ? `${arc * passed / total} 100` : undefined} />
          )}
        </svg>}
        {children}
        {total > 0 && (
          <span className="progress-banner__score">
            <strong>{passed}</strong> / {total}
          </span>
        )}
      </span>
      <span className="progress-banner__link clay-raised-sm">
        <ClayText text={title} />
        <span className="progress-banner__arrow ui-action-surface">
          {loading ? <LoaderCircle size={16} className="motion-safe:animate-spin" /> : <ArrowRight size={16} />}
        </span>
      </span>
      {total > 0 && <span className="sr-only">{label} {passed} из {total}</span>}
    </button>
  );
}
