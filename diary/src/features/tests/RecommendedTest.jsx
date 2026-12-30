import { ArrowRight } from '../../components/ClayIcon';
import NextTestBanner from './NextTestBanner';
import { nextTestStep } from './testProgress';
import { currentUser } from '../../utils/platform';

// Вопросы подбора выбирают тест, они не дают результата самого теста.
export default function RecommendedTest({ test, open, retake }) {
  if (import.meta.env.BASE_URL === '/test/' && test.passed) return <button type="button"
    className="ui-button ui-button--primary" onClick={open}>Посмотреть результат<ArrowRight size={20}/></button>;
  const progress = !test.passed && nextTestStep(currentUser()?.id, [test]).progress;
  if (progress) return <NextTestBanner name={test.name} progress={progress} onOpen={open}/>;
  return <>
    <button className="ui-button ui-button--primary start-recommended" type="button"
      onClick={test.passed ? () => retake(test) : open}>
      {test.passed ? 'Пройти заново' : 'Пройти тест'}<ArrowRight size={20}/>
    </button>
    {test.passed && <button type="button" className="ui-button ui-button--secondary" onClick={open}>
      Посмотреть прошлый результат
    </button>}
  </>;
}
