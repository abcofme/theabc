import still from '../../assets/intro/pondering.webp';
import motion from '../../assets/intro/pondering-motion.webp';
import './thinking.css';

export default function Pondering({ root }) {
  return <div ref={root} className="dialog-thinking is-pondering" role="status">
    <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={motion} />
      <img src={still} alt="" width="336" height="256" draggable="false" />
    </picture>
    <span>Думаю над ответом<span className="dialog-dots" aria-hidden="true"><i /><i /><i /></span></span>
  </div>;
}
