import { ArrowRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import cards from '../../assets/progress/test-cards.webp';
import './next-test-banner.css';

export default function NextTestBanner({ name, progress, onOpen, label = 'Следующий тест' }) {
  const action = progress?.pending ? 'Завершить тест' : progress ? 'Продолжить тест' : label;

  return (
    <button type="button" className="next-test-banner clay-raised-sm" onClick={onOpen}>
      <img className="next-test-banner__art" src={cards} alt="" width="80" height="80" draggable="false" />
      <span className="next-test-banner__body">
        <ClayText className="next-test-banner__label" text={action} />
        <span className="next-test-banner__name">{name}</span>
        {progress && (
          <span className="next-test-banner__progress">
            {progress.pending ? 'Ответы сохранены' : `Вопрос ${progress.question} из ${progress.total}`}
            <span className="next-test-banner__track clay-pressed" aria-hidden="true">
              <span style={{ width: `${progress.question / progress.total * 100}%` }} />
            </span>
          </span>
        )}
      </span>
      <span className="next-test-banner__arrow ui-action-surface" aria-hidden="true">
        <ArrowRight size={20} />
      </span>
    </button>
  );
}
