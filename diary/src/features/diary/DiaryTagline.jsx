import ClayText from '../../components/ClayText';

export default function DiaryTagline({ compact = false }) {
  return (
    <div className="diary-tagline">
      <ClayText text="Дневник разговаривает с тобой" />
      <p className="ui-secondary mt-2">
        {compact
          ? 'Он помнит каждую запись и помогает тебе понять себя.'
          : 'Он помнит каждую запись. Уникальная система «Азбуки Я» связывает твои истории с результатами тестов и собирает их в личные отчёты.'}
      </p>
    </div>
  );
}
