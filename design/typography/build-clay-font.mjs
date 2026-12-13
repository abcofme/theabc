// Офлайн-сборка из корня проекта. Только для пересборки шрифтов нужен @napi-rs/canvas 1.2.1.
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = 'diary/src/assets/clay-font/';
const { height } = JSON.parse(readFileSync(dir + 'glyphs.json'));

// Ширина, толщина штриха и центральные линии новых знаков в координатах исходной кириллицы.
const signs = {
  '@': [110, 13, 'M77 115C18 138 -9 56 39 33C88 9 117 84 87 94Q69 99 72 79L76 54M74 63C66 43 41 50 38 73S63 100 72 79'],
  '$': [84, 18, 'M66 46C52 29 18 36 18 54C18 77 68 64 68 89C68 109 33 115 16 98M42 25V117'],
  '*': [78, 17, 'M39 36V91M15 50L63 77M15 77L63 50'],
  '<': [75, 18, 'M59 44L15 72L59 100'],
  '>': [75, 18, 'M16 44L60 72L16 100'],
  '[': [58, 18, 'M42 31H18V112H42'],
  ']': [58, 18, 'M16 31H40V112H16'],
  '{': [68, 17, 'M53 29C22 29 46 69 14 71C46 73 22 114 53 114'],
  '}': [68, 17, 'M15 29C46 29 22 69 54 71C22 73 46 114 15 114'],
  '|': [38, 19, 'M19 30V113'],
  '^': [78, 17, 'M15 64L39 35L63 64'],
  '_': [86, 15, 'M13 117H73'],
  '`': [48, 17, 'M15 27L33 47'],
  '~': [91, 17, 'M15 78C36 46 51 98 76 65'],
  '€': [95, 15, 'M80 42C16 9 14 135 80 103M13 63H65M13 82H60'],
  '£': [89, 17, 'M69 45C62 29 30 30 30 54C30 88 34 95 16 108H73M15 75H54'],
  '¥': [94, 15, 'M15 35L47 77L79 35M47 77V111M21 74H73M21 94H73'],
  '¢': [78, 14, 'M63 53C6 19 -6 128 63 94M45 31V116'],
  '₴': [93, 14, 'M21 43C45 22 87 39 65 58L27 86C2 110 49 120 74 100M12 63H81M12 82H81'],
  '₸': [92, 17, 'M15 35H77M15 60H77M46 60V111'],
  '₹': [86, 14, 'M14 35H72M14 56H72M27 35C61 35 64 76 17 76L57 111'],
  '§': [80, 14, 'M61 35C42 14 1 36 37 55C67 69 76 78 53 93M19 108C39 130 78 108 43 89C13 75 4 66 27 51'],
  '©': [107, 12, 'M96 72A42 42 0 1 1 12 72A42 42 0 1 1 96 72ZM65 57C30 35 26 110 65 88'],
  '®': [107, 12, 'M96 72A42 42 0 1 1 12 72A42 42 0 1 1 96 72ZM41 92V52H56C75 52 75 73 56 73H43M53 73L69 92'],
  '™': [102, 12, 'M11 33H41M26 33V69M55 69V33L73 56L91 33V69'],
  '°': [58, 12, 'M46 46A17 17 0 1 1 12 46A17 17 0 1 1 46 46Z'],
  '‰': [139, 12, 'M19 110L84 34M46 49A17 17 0 1 1 12 49A17 17 0 1 1 46 49ZM88 95A15 15 0 1 1 58 95A15 15 0 1 1 88 95ZM128 95A15 15 0 1 1 98 95A15 15 0 1 1 128 95Z'],
  '±': [84, 16, 'M42 37V84M16 61H68M16 108H68'],
  '÷': [84, 19, 'M42 42V43M16 73H68M42 103V104'],
  '≠': [87, 15, 'M15 58H72M15 86H72M23 110L64 35'],
  '≈': [90, 14, 'M14 61C34 31 51 79 76 50M14 94C34 64 51 112 76 83'],
  '≤': [80, 15, 'M65 37L15 62L65 86M15 109H65'],
  '≥': [80, 15, 'M15 37L65 62L15 86M15 109H65'],
  '∞': [118, 16, 'M59 72C-1 162 0 -18 59 72C119 162 118 -18 59 72Z'],
  '√': [99, 17, 'M15 78L27 73L44 109L83 32'],
  '∑': [91, 17, 'M74 36H17L53 72L17 109H74'],
  'π': [91, 16, 'M14 55Q17 49 31 49H77M33 51L26 107M62 50V95Q62 111 75 107'],
  '∆': [102, 15, 'M15 108L51 34L87 108Z'],
  '•': [45, 28, 'M22 72V73'],
  '‹': [52, 16, 'M37 50L14 72L37 94'],
  '›': [52, 16, 'M15 50L38 72L15 94'],
  '↑': [90, 17, 'M45 107V36M15 66L45 36L75 66'],
  '↓': [90, 17, 'M45 36V107M15 77L45 107L75 77'],
  '←': [103, 17, 'M87 72H16M46 42L16 72L46 102'],
  '→': [103, 17, 'M16 72H87M57 42L87 72L57 102'],
  '↔': [118, 16, 'M16 72H102M42 45L15 72L42 99M76 45L103 72L76 99'],
  '↗': [90, 17, 'M16 101L74 43M29 43H74V88'],
  '↘': [90, 17, 'M16 43L74 101M29 101H74V56'],
  '✓': [94, 20, 'M17 76L38 101L77 43'],
  '★': [107, 18, 'M53 33L64 59L92 60L70 79L78 108L53 91L29 108L37 79L15 60L43 59Z'],
  '♥': [104, 18, 'M52 108C-24 41 41 17 52 59C63 17 128 41 52 108Z'],
};

function extras() {
  const glyphs = {};
  let x = 0, y = 0, width = 0;
  for (const [char, [advance]] of Object.entries(signs)) {
    if (x + advance > 920) { y += height; x = 0; }
    glyphs[char] = [x, y, advance];
    x += advance + 3;
    width = Math.max(width, x);
  }
  const canvas = createCanvas(width, y + height);
  const ctx = canvas.getContext('2d');
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [char, [left, top]] of Object.entries(glyphs)) {
    const [, stroke, path] = signs[char];
    ctx.setTransform(1, 0, 0, 1, left, top);
    ctx.lineWidth = stroke;
    const shape = new Path2D(path);
    ctx.stroke(shape);
    if ('★♥'.includes(char)) ctx.fill(shape);
  }
  ctx.resetTransform();

  // Скруглённая фаска по контуру. Свет падает сверху слева.
  const pixels = ctx.getImageData(0, 0, width, canvas.height);
  const alpha = (i, dx, dy) => (pixels.data[i + 4 * (dy * width + dx) + 3] || 0) / 255;
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (!pixels.data[i + 3]) continue;
    let light = 0;
    for (let r = 1; r <= 8; r++) {
      const d = Math.round(r / 2);
      light += (1 - alpha(i, -d, -r)) * 3.8 - (1 - alpha(i, d, r)) * 11
        - (2 - alpha(i, r, 0) - alpha(i, -r, 0)) * 2.4;
    }
    const grain = 3 * Math.sin(i * 3.12) + 2 * Math.cos(i * 0.63);
    pixels.data.set([244 + light + grain, 224 + light + grain, 197 + light + grain], i);
  }
  ctx.putImageData(pixels, 0, 0);
  const metrics = { sheet: [canvas.width, canvas.height], glyphs };
  writeFileSync(dir + 'extras.json', JSON.stringify(metrics, null, 2).replace(/\[\s*([\d,\s]+)\s*\]/g, (_, v) => '[' + v.trim().replace(/,\s*/g, ', ') + ']') + '\n');
  writeFileSync(dir + 'extras.webp', canvas.toBuffer('image/webp', 94));
}

extras();
for (const name of ['glyphs', 'latin', 'symbols', 'extras']) {
  const image = await loadImage(dir + name + '.webp');
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    // Расширяем диапазон бликов на тёмном материале, сохраняя маску, фактуру и метрики.
    const value = data[i] * 0.26 + data[i + 1] * 0.67 + data[i + 2] * 0.07;
    const shade = Math.min(1, Math.max(0, (value - 130) / 97));
    const highlight = Math.max(0, (value - 227) / 28) ** 1.5;
    data.set([58 + 68 * shade + 60 * highlight, 11 + 29 * shade + 65 * highlight, 26 + 37 * shade + 58 * highlight], i);
  }
  ctx.putImageData(pixels, 0, 0);
  writeFileSync(dir + name + '-burgundy.webp', canvas.toBuffer('image/webp', 90));
}
