import { start, end, week } from './winter.js';
import { appearanceKeyFor } from './appearance.js';
import { runKey } from '../auth/firstRun.js';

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
        const week = ${JSON.stringify(week)};
        const day = (date - ${Date.parse(start)}) / 86400000;
        const root = document.documentElement;
        const meta = document.querySelector('meta[name="theme-color"]');
        let winter = date >= ${Date.parse(start)} && date <= ${Date.parse(end)} ? week[day % week.length] : null;
        try {
          const choice = ${base === '/test/' ? `(globalThis.sessionStorage?.getItem('${runKey}') ? sessionStorage : localStorage)` : 'localStorage'}.getItem('${appearanceKeyFor(base)}');
          if (choice === 'light' || choice === 'dark') {
            root.dataset.theme = choice;
            meta.content = choice === 'dark' ? '#3B1819' : '#E6D0AD';
            return;
          }
          winter = week.find(item => item.id === choice) ?? winter;
        } catch { /* По календарю */ }
        if (!winter) return;
        root.dataset.winter = winter.id;
        root.dataset.theme = winter.theme;
        const color = getComputedStyle(root).getPropertyValue('--winter-top').trim();
        meta.content = color;
      })();`,
    }];
  },
};
