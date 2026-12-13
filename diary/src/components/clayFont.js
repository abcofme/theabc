import russian from '../assets/clay-font/glyphs.json';
import latin from '../assets/clay-font/latin.json';
import symbols from '../assets/clay-font/symbols.json';
import extras from '../assets/clay-font/extras.json';

const sheets = import.meta.glob('../assets/clay-font/*.webp', { eager: true, query: '?url', import: 'default' });
const { height, ascent } = russian;

function sheetUrl(name, theme) {
  const suffix = theme === 'light' ? '-burgundy' : '';
  return sheets[`../assets/clay-font/${name}${suffix}.webp`];
}

export const symbolSprite = theme => sheetUrl('symbols', theme);

// Обе палитры используют одни метрики. Вычисляем координаты один раз для всего приложения.
function makeFont(theme) {
  const styles = new Map();
  for (const [name, { sheet, glyphs }] of Object.entries({ glyphs: russian, latin, symbols, extras })) {
    const url = sheetUrl(name, theme);
    for (const [char, [x, y, width]] of Object.entries(glyphs)) {
      styles.set(char, {
        backgroundImage: `url("${url}")`,
        '--clay-sheet-w': sheet[0] / height,
        '--clay-sheet-h': sheet[1] / height,
        '--clay-x': x / height,
        '--clay-y': y / height,
        '--clay-w': width / height,
      });
    }
  }
  return styles;
}

export const baseline = { '--clay-descent': (height - ascent) / height };
export const clayFonts = { light: makeFont('light'), dark: makeFont('dark') };
