import { lazy, Suspense } from 'react';
import ClayBanner from '../../components/ClayBanner';
import { useTheme } from '../../context/theme';

const ValuesCover = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./ValuesCover')) : null;

export default function ReportCover({ id, type, onClick, hint }) {
  const { winter } = useTheme();
  if (ValuesCover && type.id === 'values') return <Suspense fallback={<p>{type.title}</p>}>
    <ValuesCover type={type} onClick={onClick} hint={hint} />
  </Suspense>;
  return (
    <>
      <ClayBanner id={id} kind="report" title={type.shortTitle} description={type.subtitle} image={type.image} question={type.question} />
      {!winter && <p className="report-question">{type.question}</p>}
    </>
  );
}
