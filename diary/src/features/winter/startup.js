import { start, end, winterWeek } from './winter.js';

// Выбираем тему до первого кадра заставки и в окне оплаты, где нет React.
// Берём локальную дату, а разницу в днях считаем без смещений часовых поясов.
let base;
export default {
  configResolved(config) { base = config.base; },
  name: 'winter-startup',
  transformIndexHtml() {
    return [{
      tag: 'script',
      injectTo: 'head',
      children: `(() => {
        const now = new Date();
        const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
        if (date < ${Date.parse(start)} || date > ${Date.parse(end)}) return;
        const week = ${JSON.stringify(winterWeek(base))};
        const day = (date - ${Date.parse(start)}) / 86400000;
        const root = document.documentElement;
        const winter = week[day % week.length];
        root.dataset.winter = winter.id;
        root.dataset.theme = winter.theme;
        const color = getComputedStyle(root).getPropertyValue('--winter-top').trim();
        document.querySelector('meta[name="theme-color"]').content = color;
      })();`,
    }];
  },
};
