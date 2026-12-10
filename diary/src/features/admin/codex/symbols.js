import logoUrl from '../../../assets/logo.webp';
// Монохромные символы интерфейса. Шрифтовые значки и emoji не используются.
const SVG_NS = 'http://www.w3.org/2000/svg';
const shapes = {
  plus: [['path', { d: 'M12 4v16M4 12h16' }]],
  chat: [['path', { d: 'M3 4h18v13H9l-6 4Z' }]],
  external: [['path', { d: 'M14 3h7v7M21 3 10 14M10 5H3v16h16v-7' }]],
  folder: [['path', { d: 'M3 7V4h6l3 3h9v13H3Z' }]],
  menu: [['path', { d: 'M3 6h18M3 12h18M3 18h18' }]],
  send: [['path', { d: 'M12 21V3M5 10l7-7 7 7' }]],
  stop: [['rect', { x: 5, y: 5, width: 14, height: 14 }]],
  close: [['path', { d: 'M5 5l14 14M19 5 5 19' }]],
  settings: [
    ['path', { d: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10' }],
    ['rect', { x: 7, y: 4, width: 4, height: 4 }],
    ['rect', { x: 13, y: 10, width: 4, height: 4 }],
    ['rect', { x: 7, y: 16, width: 4, height: 4 }],
  ],
  code: [['path', { d: 'm8 5-6 7 6 7M16 5l6 7-6 7M14 3l-4 18' }]],
  chevron: [['path', { d: 'm6 9 6 6 6-6' }]],
  check: [['path', { d: 'm4 12 5 5L20 6' }]],
  pending: [['path', { d: 'M12 3a9 9 0 1 1-9 9M12 7v5l4 2' }]],
  circle: [['circle', { cx: 12, cy: 12, r: 7 }]],
  error: [
    ['rect', { x: 3, y: 3, width: 18, height: 18 }],
    ['path', { d: 'M12 7v6M12 16v1' }],
  ],
};

export function icon(name) {
  const span = document.createElement('span');
  span.className = 'cx-icon';
  span.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'square', 'stroke-linejoin': 'miter', focusable: 'false', 'aria-hidden': 'true' })) svg.setAttribute(key, value);
  for (const [tag, attributes] of shapes[name] || shapes.circle) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, String(value));
    svg.append(shape);
  }
  span.append(svg);
  return span;
}

/** Логотип Азбуки Я из общих ресурсов приложения. */
export function brandLogo(className = 'cx-logo') {
  const image = document.createElement('img');
  image.className = className;
  image.src = logoUrl;
  image.alt = 'Азбука Я';
  image.width = image.classList.contains('cx-empty-logo') ? 56 : 32;
  image.height = image.width;
  image.decoding = 'async';
  image.draggable = false;
  return image;
}
