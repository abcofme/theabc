import ClayBanner from '../../components/ClayBanner';
import { useTheme } from '../../context/theme';

export default function ReportCover({ id, type }) {
  const { winter } = useTheme();
  return (
    <>
      <ClayBanner id={id} kind="report" title={type.shortTitle} description={type.subtitle} image={type.image} question={type.question} />
      {!winter && <p className="report-question">{type.question}</p>}
    </>
  );
}
