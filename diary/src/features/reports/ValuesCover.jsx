import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import heart from '../../assets/reports/my-values.webp';
import './values.css';

export default function ValuesCover({ type, onClick, hint }) {
  const Container = onClick ? 'button' : 'div';
  return <Container className="values-cover clay-raised-sm" onClick={onClick} type={onClick ? 'button' : undefined}>
    <img src={heart} alt="" width="90" height="90" />
    <span>
      <ClayText className="block text-lg" text={type.shortTitle} />
      <span className="ui-secondary block mt-1">{hint || type.question}</span>
    </span>
    {onClick && <ChevronRight size={17} />}
  </Container>;
}
