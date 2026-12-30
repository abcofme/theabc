export const certificateDesigns = {
  30: {
    scene: new URL('../../assets/winter/cocoa.webp', import.meta.url).href,
    term: 'на месяц', ink: '#812034', paper: '#fff7ec',
    title: 'Время для себя',
    wish: 'Завари какао и расскажи дневнику, как прошёл день.',
  },
  90: {
    scene: new URL('../../assets/winter/moon.webp', import.meta.url).href,
    term: 'на 3 месяца', ink: '#182e55', paper: '#faf8f2', dark: true,
    title: 'Вечера без спешки',
    wish: 'Пусть в конце каждого дня будет время выдохнуть.',
  },
  180: {
    scene: new URL('../../assets/winter/post.webp', import.meta.url).href,
    term: 'на полгода', ink: '#174762', paper: '#f7fbfa',
    title: 'Подарок, который сближает',
    wish: 'Полгода, чтобы лучше понять себя и близких.',
  },
  360: {
    scene: new URL('../../assets/winter/pine.webp', import.meta.url).href,
    term: 'на год', ink: '#10442f', paper: '#fff9ed', dark: true,
    title: 'Год маленьких открытий',
    wish: 'Пусть будет больше времени для того, что тебе важно.',
  },
};

// У оплаченного подарка и срок, и одноразовая ссылка приходят из истории.
// Выбор другого срока в форме покупки влияет только на образец.
export function certificateFor({ previewDays, gift }) {
  if (gift && (!gift.link || gift.claimed_at)) return null;
  const days = gift ? gift.days : previewDays;
  if (!Object.hasOwn(certificateDesigns, days)) return null;
  return { ...certificateDesigns[days], days, link: gift?.link ?? null };
}
