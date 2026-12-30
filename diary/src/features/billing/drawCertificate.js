import qrcode from 'qrcode-generator';
import russian from '../../assets/clay-font/glyphs.json';
import latin from '../../assets/clay-font/latin.json';
import logo from '../../assets/winter/logo.webp';
import star from '../../assets/ember/star.webp';
import { daysLabel } from '../diary/utils';
import { certificateFor } from './certificateDesigns';

const sheetsByName = import.meta.glob('../../assets/clay-font/{glyphs,latin}{,-burgundy}.webp', { eager: true, import: 'default' });

async function load(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// Плашка и логотип используют те же пластилиновые буквы, что и приложение.
function clay(ctx, sheets, text, x, baseline, width) {
  const chars = Array.from(text, char => {
    if (char === ' ') return { w: 42 };
    const index = russian.glyphs[char] ? 0 : 1;
    const [sx, sy, w] = (index ? latin : russian).glyphs[char];
    return { img: sheets[index], sx, sy, w };
  });
  const scale = width / chars.reduce((total, char) => total + char.w, 0);
  for (const { img, sx, sy, w } of chars) {
    if (img) ctx.drawImage(img, sx, sy, w, russian.height,
      x, baseline - russian.ascent * scale, w * scale, russian.height * scale);
    x += w * scale;
  }
}

function label(ctx, text, x, y, size, color, max, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y, max);
}

function line(ctx, x, y, width, color, thickness = 3) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, thickness);
}

function circle(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function resolution(ctx, x, positive, title, words) {
  const ink = positive ? '#145bad' : '#b32835';
  circle(ctx, x + 47, 991, 27, ink);
  line(ctx, x + 33, 988, 28, '#fff', 6);
  if (positive) line(ctx, x + 44, 977, 6, '#fff', 28);
  label(ctx, title, x + 93, 1006, 43, ink, 406, 800);
  words.forEach((word, i) => label(ctx, word, x + 94, 1066 + i * 53, 40, ink, 425, 540));
}

// QR строится на устройстве. Сервер уже отдал единственную ссылку на оплаченный
// подарок. В образце вместо неё только текст, который не открывает приложение.
function drawCode(ctx, link, days) {
  const code = qrcode(0, 'M');
  code.addData(link || `Azbuka Ya | Premium | ${days} days | SAMPLE ONLY`);
  code.make();
  const count = code.getModuleCount();
  const size = 352;
  const cell = Math.floor(size / (count + 8)); // Белое поле не менее четырёх модулей.
  const pad = Math.floor((size - cell * count) / 2);
  ctx.save();
  ctx.translate(788, 1414);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#081826';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (code.isDark(row, col)) ctx.fillRect(pad + col * cell, pad + row * cell, cell, cell);
    }
  }
  if (!link) {
    line(ctx, 0, 141, size, '#fff', 70);
    label(ctx, 'ОБРАЗЕЦ', size / 2, 192, 44, '#a93034', 290, 850, 'center');
  }
  ctx.restore();
}

function signature(ctx, x, title, value, ink) {
  label(ctx, title, x, 1320, 39, ink, 90);
  line(ctx, x + 102, 1330, 400, ink + '80');
  label(ctx, value.trim(), x + 302, 1316, 46, ink, 392, 600, 'center');
}

// 10 × 15 см при печати. На экране, в файле и в меню «Поделиться» один PNG.
export async function drawCertificate({ days, link, style, to, from }) {
  const { scene, term, ink, dark, paper, title, wish } = certificateFor({ previewDays: days, style });
  const [header, book, spark, ...sheets] = await Promise.all([
    scene, logo, star,
    ...['glyphs', 'latin'].map(key =>
      sheetsByName[`../../assets/clay-font/${key}${dark ? '' : '-burgundy'}.webp`]),
  ].map(load));
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1800;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(header, 0, 0, 1200, 600);
  ctx.drawImage(book, 52, 48, 116, 116);
  clay(ctx, sheets, 'Азбука Я', 186, 128, 322);
  ctx.letterSpacing = '2px';
  label(ctx, 'ПОДАРОЧНЫЙ СЕРТИФИКАТ', 70, 241, 32, dark ? '#ffda80' : ink, 545, 760);
  ctx.letterSpacing = '0px';
  clay(ctx, sheets, 'Premium', 62, 383, 548);
  label(ctx, term, 68, 487, 76, dark ? '#fff1cf' : ink, 510, 750);

  // Кант зимнего конверта.
  for (let x = -24; x < 1224; x += 60) {
    ctx.fillStyle = x % 120 === 36 ? '#cf4441' : ink;
    ctx.beginPath();
    ctx.moveTo(x, 600);
    ctx.lineTo(x + 30, 600);
    ctx.lineTo(x + 12, 618);
    ctx.lineTo(x - 18, 618);
    ctx.fill();
  }
  ctx.drawImage(spark, 66, 654, 67, 67);
  ctx.drawImage(spark, 1067, 654, 67, 67);
  label(ctx, title, 600, 699, 61, ink, 914, 830, 'center');
  label(ctx, wish, 600, 754, 41, ink, 1090, 570, 'center');
  ['Тебя ждут тесты, дневник с ИИ, личные отчёты,', 'анализ совместимости и практики перед сном.'].forEach((str, i) =>
    label(ctx, str, 600, 811 + i * 47, 39, '#383336', 1084, 460, 'center'));
  line(ctx, 70, 918, 185, '#c59852');
  line(ctx, 945, 918, 185, '#c59852');
  label(ctx, 'Моё решение на Новый год', 600, 935, 46, ink, 646, 780, 'center');
  line(ctx, 599, 970, 2, '#c5985270', 267);
  resolution(ctx, 87, true, 'Беру с собой', ['Счастье', 'Отдых', 'Спокойствие', 'Гармонию']);
  resolution(ctx, 632, false, 'Оставляю позади', ['Стресс', 'Бессонницу', 'Выгорание', 'Негативные мысли']);
  signature(ctx, 70, 'Для', to, ink);
  signature(ctx, 630, 'От', from, ink);

  ctx.fillStyle = ink;
  ctx.fillRect(0, 1380, 1200, 420);
  for (let x = 20; x < 1200; x += 40) circle(ctx, x, 1380, 8, paper);
  label(ctx, 'С Новым годом!', 66, 1491, 68, '#ffda80', 670, 830);
  label(ctx, `Premium на ${daysLabel(days)}`, 67, 1563, 47, '#fff9ed', 664);
  ['Открой ссылку или сканируй QR-код.', 'В Telegram нажми «Принять подарок».'].forEach((str, i) =>
    label(ctx, str, 68, 1658 + i * 56, 39, '#fff9ed', 666, 510));
  drawCode(ctx, link, days);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG')), 'image/png'));
}
