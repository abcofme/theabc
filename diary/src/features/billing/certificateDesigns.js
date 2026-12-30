import { daysLabel } from '../diary/utils.js';

export const certificateDesigns = {
  cocoa: {
    name: 'Какао', scene: new URL('../../assets/winter/cocoa.webp', import.meta.url).href,
    ink: '#812034', paper: '#fff7ec',
    title: 'Время для себя',
    wish: 'Завари какао и расскажи дневнику, как прошёл день.',
  },
  moon: {
    name: 'Домик', scene: new URL('../../assets/winter/moon.webp', import.meta.url).href,
    ink: '#182e55', paper: '#faf8f2', dark: true,
    title: 'Вечера без спешки',
    wish: 'Пусть в конце каждого дня будет время выдохнуть.',
  },
  post: {
    name: 'Почта', scene: new URL('../../assets/winter/post.webp', import.meta.url).href,
    ink: '#174762', paper: '#f7fbfa',
    title: 'Подарок, который сближает',
    wish: 'Пусть у тебя будет время лучше узнать себя и близких.',
  },
  pine: {
    name: 'Ёлка', scene: new URL('../../assets/winter/pine.webp', import.meta.url).href,
    ink: '#10442f', paper: '#fff9ed', dark: true,
    title: 'Маленькие открытия',
    wish: 'Пусть будет больше времени для того, что тебе важно.',
  },
};

const terms = {
  30: ['на месяц', 'cocoa'],
  90: ['на 3 месяца', 'moon'],
  180: ['на полгода', 'post'],
  360: ['на год', 'pine'],
};

// У оплаченного подарка и срок, и одноразовая ссылка приходят из истории.
// Выбор дизайна не может изменить ни то, ни другое.
export function certificateFor({ previewDays, gift, style }) {
  if (gift && (!gift.link || gift.claimed_at)) return null;
  const days = gift ? gift.days : previewDays;
  if (!Object.hasOwn(terms, days)) return null;
  const [term, fallback] = terms[days];
  const key = Object.hasOwn(certificateDesigns, style) ? style : fallback;
  return { ...certificateDesigns[key], style: key, term, days, link: gift?.link ?? null };
}

// На этом устройстве запоминаем только название оформления конкретного заказа.
export function saveCertificateStyle(payment, style) {
  if (!payment || !Object.hasOwn(certificateDesigns, style)) return;
  try { localStorage.setItem('azbuka-certificate:' + payment, style); } catch { /* приватный режим */ }
}

export function readCertificateStyle(payment) {
  if (!payment) return null;
  try { return localStorage.getItem('azbuka-certificate:' + payment); } catch { return null; }
}

export function certificateShare(file, days, link) {
  // Один текст вместе с файлом — отдельное поле url некоторые приложения отбрасывают.
  return { files: [file], text: `🎁 Тебе в подарок Premium на ${daysLabel(days)} в «Азбуке Я»!\n\nОткрой ссылку и нажми «Принять подарок».\n${link}` };
}

// При вставке с форматированием виден текст ссылки. Для обычного текста оставляем тот же адрес, что в QR.
export async function copyGiftLink(link) {
  if (navigator.clipboard?.write && window.ClipboardItem) {
    const anchor = document.createElement('a');
    anchor.href = link;
    anchor.textContent = '🎁 Открыть подарок в «Азбуке Я»';
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([anchor.outerHTML], { type: 'text/html' }),
        'text/plain': new Blob([link], { type: 'text/plain' }),
      })]);
      return;
    } catch { /* Некоторые WebView разрешают только обычный текст. */ }
  }
  await navigator.clipboard.writeText(link);
}
