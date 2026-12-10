import { api } from '../../../utils/api';
import { currentUser } from '../../../utils/platform';

export const get = path => api(path);
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const accountKey = () => String(currentUser()?.id || '');
export const errorText = error => error?.message || 'Не удалось выполнить действие';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'attrs') for (const [a, av] of Object.entries(v)) { if (av !== undefined && av !== null && av !== false) el.setAttribute(a, av === true ? '' : String(av)); }
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'css') for (const [p, pv] of Object.entries(v)) el.style.setProperty(p, pv);
    else el[k] = v;
  }
  return fill(el, ...children);
}

/** Добавить детей, пропуская пустое: условные пункты (`cond && h(...)`) дают false/null — это не текст. */
export function fill(el, ...children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}


export function toast(message) {
 const notice = h('div', { class: 'abc-codex-toast', text: message, attrs: { role: 'status' } });
 document.body.append(notice);
 setTimeout(() => notice.remove(), 4500);
}
