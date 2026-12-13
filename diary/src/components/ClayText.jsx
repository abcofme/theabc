import { useTheme } from '../context/theme';
import { baseline, clayFonts } from './clayFont';
import './clay-text.css';

export default function ClayText({ text, as: Tag = 'span', className = '', inverse = false, ...props }) {
  const { theme } = useTheme();
  const inverseTheme = theme === 'light' ? 'dark' : 'light';
  const font = clayFonts[inverse ? inverseTheme : theme];
  const words = String(text).normalize().split(/(\s+)/).flatMap(word => /\s/.test(word) ? word : word.match(/[^-]+-?|-/g) || []);
  return (
    <Tag className={`clay-text ${className}`.trim()} data-clay-inverse={inverse || undefined} {...props}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" style={baseline}>
        {words.map((word, i) => (/\s/.test(word)
          ? ' '
          : (
            <span key={i} className="clay-text__word">
              {Array.from(word, (char, j) => {
                const style = font.get(char);
                return style
                  ? <span key={j} className="clay-text__glyph" style={style} />
                  : <span key={j} className="clay-text__fallback">{char}</span>;
              })}
            </span>
          )))}
      </span>
    </Tag>
  );
}
