import { get, post, h, errorText, toast, accountKey } from './adapter.js';
import { icon, brandLogo } from './symbols.js';

const API = '/api/admin/codex';
let live = null;
const key = (part) => `abc-codex:${accountKey()}:${part}`;
const read = (part) => { try { return localStorage.getItem(key(part)) || ''; } catch { return ''; } };
const save = (part, value) => { try { localStorage.setItem(key(part), value || ''); } catch { /* Хранилище браузера может быть недоступно. */ } };
function button(label, fn, cls = '', name) { return h('button', { class: `cx-button ${cls}`, attrs: { type: 'button', title: label }, on: { click: fn } }, name && icon(name), h('span', { text: label })); }
const running = (thread) => ['running', 'inProgress', 'starting', 'waiting_approval'].includes(thread?.status);
const stamp = (value) => { if (!value) return ''; const date = new Date(value); if (!Number.isFinite(date.getTime())) return ''; return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); };
const statusText = (value) => ({ running: 'Работает', starting: 'Запускается', waiting_approval: 'Ждёт разрешения', completed: 'Код готов', failed: 'Ошибка', interrupted: 'Остановлено', idle: 'Готов к работе' })[value] || 'Готов к работе';
const safeUrl = (value) => { try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; } catch { return null; } };
function displayText(value) { return typeof value === 'string' ? value : value ? JSON.stringify(value, null, 2) : ''; }

/** Small, text-only Markdown renderer. HTML from the model is never parsed. */
function inlineMarkdown(value, depth = 0) {
  const fragment = document.createDocumentFragment();
  const source = String(value || '');
  if (depth > 3) { fragment.append(document.createTextNode(source)); return fragment; }
  const pattern = /(`+)([^\n]*?)\1|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^)\n]+)\)/g;
  let offset = 0;
  for (const match of source.matchAll(pattern)) {
    fragment.append(document.createTextNode(source.slice(offset, match.index)));
    if (match[1]) fragment.append(h('code', { class: 'cx-inline-code', text: match[2] }));
    else if (match[3]) fragment.append(h('strong', {}, inlineMarkdown(match[3], depth + 1)));
    else {
      const label = match[4], destination = match[5].trim().replace(/^<(.+)>$/, '$1');
      const url = safeUrl(destination);
      if (url) fragment.append(h('a', { class: 'cx-message-link', attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } }, inlineMarkdown(label, depth + 1)));
      else if (/^\/(?!\/)/.test(destination) || /^file:\/\//i.test(destination)) fragment.append(h('code', { class: 'cx-inline-code cx-file-reference', text: label.replace(/^`+|`+$/g, ''), attrs: { title: destination } }));
      else fragment.append(document.createTextNode(match[0]));
    }
    offset = match.index + match[0].length;
  }
  fragment.append(document.createTextNode(source.slice(offset)));
  return fragment;
}

export function disposeCodex() {
  document.body.classList.remove('abc-codex-view');
  if (!live) return;
  live.closed = true;
  clearTimeout(live.timer);
  live.modal?.remove();
  document.removeEventListener('keydown', live.keydown);
  live = null;
}

export async function renderCodex(el) {
  disposeCodex();
  document.body.classList.add('abc-codex-view');
  const s = live = { closed: false, projectId: read('project') || '2a6b2121-0a5e-461b-b2cd-ede69102c2e3', threadId: read('thread'), projects: [], threads: [], detail: null, status: null, busy: false, timer: null, refreshId: 0, signature: '', modal: null, authPending: false, deployments: new Map(), publishDialog: null, deploymentPollAt: 0 };
  const alive = () => live === s && !s.closed && el.isConnected;
  const shell = h('section', { class: 'cx-shell', attrs: { 'aria-label': 'Codex' } });
  s.sidebar = h('aside', { class: 'cx-sidebar', attrs: { 'aria-label': 'Проекты и чаты' } });
  s.header = h('header', { class: 'cx-header' });
  s.banner = h('div', { class: 'cx-banner', attrs: { hidden: true, role: 'status' } });
  s.messages = h('div', { class: 'cx-messages', attrs: { 'aria-label': 'Переписка' } });
  s.transcript = h('div', { class: 'cx-transcript' });
  s.messages.append(s.transcript);
  s.input = h('textarea', { class: 'cx-input', attrs: { placeholder: 'Что нужно сделать?', 'aria-label': 'Задача для Codex', rows: 2, maxlength: 32000 }, on: { input: () => { resizeInput(); saveDraft(); updateSend(); }, keydown: (event) => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void send(); } } } });
  s.model = h('select', { class: 'cx-select', attrs: { 'aria-label': 'Модель' }, on: { change: () => save('model', s.model.value) } }, h('option', { value: '', text: 'Модель по умолчанию' }));
  s.effort = h('select', { class: 'cx-select cx-effort', attrs: { 'aria-label': 'Глубина рассуждений' }, on: { change: () => save('effort', s.effort.value) } }, [['', 'По умолчанию'], ['medium', 'Средняя глубина'], ['high', 'Высокая глубина']].map(([value, text]) => h('option', { value, text })));
  s.effort.value = read('effort');
  s.send = button('Отправить', () => void send(), 'cx-send', 'send');
  s.stop = button('Остановить', () => void stop(), 'cx-stop', 'stop');
  s.stop.hidden = true;
  s.composerNote = h('span', { class: 'cx-composer-note', text: 'Enter — отправить · Shift + Enter — новая строка' });
  s.composer = h('div', { class: 'cx-composer-wrap' }, h('div', { class: 'cx-composer' }, s.input, h('div', { class: 'cx-composer-toolbar' }, h('div', { class: 'cx-models' }, s.model, s.effort), s.stop, s.send)), h('div', { class: 'cx-composer-footer' }, s.composerNote, h('span', { class: 'cx-private', text: 'Общее пространство' })));
  const main = h('div', { class: 'cx-main' }, s.header, s.banner, s.messages, s.composer);
  const shade = h('button', { class: 'cx-shade', attrs: { type: 'button', 'aria-label': 'Закрыть список чатов' }, on: { click: () => shell.classList.remove('cx-sidebar-open') } });
  shell.append(s.sidebar, shade, main);
  el.replaceChildren(shell);
  s.keydown = (event) => { if (event.key === 'Escape') { s.modal?.remove(); s.modal = null; shell.classList.remove('cx-sidebar-open'); } if (event.key === 'Tab' && s.modal) { const elements = [...s.modal.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href],select,textarea')]; const first = elements[0], last = elements.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } } };
  document.addEventListener('keydown', s.keydown);
  drawSidebar(); drawHeader(); drawConversation(); loadDraft(); updateSend();

  function deployment() { return s.deployments.get(s.projectId); }
  function deploying() { return [...s.deployments.values()].some(item => item?.status === 'deploying'); }
  function managed(item = project()) { return item?.publication?.mode === 'existing'; }
  function reviewRequired(id = s.projectId) { return ['98b4fed8-531e-47e1-93c3-b87b4ea9c914','2a6b2121-0a5e-461b-b2cd-ede69102c2e3'].includes(id); }
  function project() { return s.projects.find(p => p.id === s.projectId); }
  function draftKey() { return `draft:${s.threadId || s.projectId || 'new'}`; }
  function saveDraft() { save(draftKey(), s.input.value); }
  function loadDraft() { s.input.value = read(draftKey()); resizeInput(); }
  function resizeInput() { s.input.style.height = 'auto'; s.input.style.height = `${Math.min(190, Math.max(62, s.input.scrollHeight))}px`; }
  function showError(err) { if (!alive()) return; s.banner.className = 'cx-banner cx-banner-error'; s.banner.textContent = errorText(err); s.banner.hidden = false; }
  function clearError() { s.banner.hidden = true; }
  function updateSend() { const active = running(s.detail?.thread); s.send.hidden = active; s.stop.hidden = !active; s.send.disabled = s.busy || deployment()?.status === 'deploying' || !s.input.value.trim() || !s.status?.authenticated; s.stop.disabled = s.busy; s.input.disabled = s.busy; s.model.disabled = active || s.busy; s.effort.disabled = active || s.busy; }
  function remember() { save('project', s.projectId); save('thread', s.threadId); }
  function drawHeader() {
    const title = s.detail?.thread?.title || 'Новый чат';
    const item = project(), existing = managed(item);
    const url = safeUrl(existing ? item.publication.url : deployment()?.url);
    const heading = h('div', { class: 'cx-heading' }, h('h1', { text: title }), h('div', { class: 'cx-subtitle' }, h('span', { class: `cx-status-dot ${running(s.detail?.thread) ? 'is-running' : ''}` }), h('span', { text: item?.name || 'Выберите проект' }), existing && h('span', { class: 'cx-managed-badge', text: 'Рабочий проект' }), s.detail?.thread && h('span', { class: 'cx-thread-state', text: s.detail.thread.publication?.status === 'awaiting_review' ? 'Ждёт утверждения' : s.detail.thread.publication?.status === 'rejected' ? 'На доработке' : s.detail.thread.publication?.status === 'queued' ? (reviewRequired() ? 'Ожидает предпросмотра' : 'Ожидает выкладки') : s.detail.thread.publication?.status === 'deploying' ? (reviewRequired() ? 'Подготовка изменений' : 'Проверка и выкладка') : s.detail.thread.publication?.status === 'failed' ? 'Ошибка выкладки' : s.detail.thread.publication?.status === 'published' && !running(s.detail.thread) ? 'Опубликовано' : statusText(s.detail.thread.status) })));
    const deploy = button(reviewRequired() ? 'Предпросмотр и выкладка' : existing ? 'Выкладка проекта' : deployment()?.status === 'deploying' ? 'Публикация…' : 'Опубликовать', () => void publish(), 'cx-deploy', existing ? 'code' : 'send');
    deploy.disabled = !s.projectId || (!existing && (s.busy || running(s.detail?.thread) || deployment()?.status === 'deploying'));
    s.header.replaceChildren(button('Проекты и чаты', () => shell.classList.toggle('cx-sidebar-open'), 'cx-mobile-menu', 'menu'), heading, h('div', { class: 'cx-header-actions' }, url && h('a', { class: 'cx-button cx-live-link', attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } }, h('span', { text: 'Открыть проект' }), icon('external')), reviewRequired() && deployment()?.review?.status === 'awaiting_review' && button('Предпросмотр', () => void openPreview(s.projectId, deployment()?.review?.id), 'cx-button cx-live-link', 'external'), deploy));
  }
  function drawSidebar() {
    const top = h('div', { class: 'cx-sidebar-top' }, h('div', { class: 'cx-brand' }, brandLogo('cx-logo'), h('strong', { text: 'Codex' })), button('Новый чат', () => void selectThread(''), 'cx-new-chat', 'plus'));
    const projects = h('div', { class: 'cx-projects' }, h('div', { class: 'cx-section-heading' }, h('span', { text: 'Проекты' }), button('Создать проект', () => createProject(), 'cx-icon-button', 'plus')));
    if (!s.projects.length) projects.append(h('p', { class: 'cx-sidebar-empty', text: s.status ? 'Создайте первый проект' : 'Подключение…' }));
    for (const p of s.projects) {
      const row = button(p.name, () => void selectProject(p.id), `cx-project ${p.id === s.projectId ? 'is-selected' : ''}`, 'folder');
      row.setAttribute('aria-pressed', String(p.id === s.projectId)); projects.append(row);
      if (p.id === s.projectId) {
        const list = h('div', { class: 'cx-thread-list' });
        for (const t of s.threads) {
          const item = h('button', { class: `cx-thread ${t.id === s.threadId ? 'is-active' : ''}`, attrs: { type: 'button', 'aria-current': t.id === s.threadId ? 'page' : null, title: t.title || 'Новый чат' }, on: { click: () => void selectThread(t.id) } }, h('span', { class: `cx-thread-dot ${running(t) ? 'is-running' : ''}` }), h('span', { class: 'cx-thread-title', text: t.title || 'Новый чат' }), h('span', { class: 'cx-thread-date', text: stamp(t.updatedAt) }));
          list.append(item);
        }
        if (!s.threads.length) list.append(h('p', { class: 'cx-no-chats', text: 'Пока нет чатов' }));
        projects.append(list);
      }
    }
    const connected = s.status?.authenticated;
    const account = button(connected ? s.status.account?.email || 'Аккаунт OpenAI подключён' : 'Подключить OpenAI', () => accountDialog(), 'cx-account', 'settings');
    const bottom = h('div', { class: 'cx-sidebar-bottom' }, account, h('div', { class: 'cx-account-state' }, h('span', { class: `cx-status-dot ${connected ? 'is-connected' : ''}` }), h('span', { text: connected ? 'Codex готов к работе' : s.status ? 'Требуется подключение' : 'Проверяем соединение' })));
    s.sidebar.replaceChildren(top, projects, bottom);
  }
  function textContent(text) {
    const wrap = h('div', { class: 'cx-message-text' });
    // Code fences are rendered as text; model output never becomes executable HTML.
    const parts = String(text || '').split(/(```[^\n]*\n[\s\S]*?```)/g);
    for (const part of parts) {
      const match = /^```([^\n]*)\n([\s\S]*?)```$/.exec(part);
      if (match) {
        const code = match[2].replace(/\n$/, '');
        const copy = button('Копировать', async () => { try { await navigator.clipboard.writeText(code); copy.querySelector('span:last-child').textContent = 'Скопировано'; setTimeout(() => { if (copy.isConnected) copy.querySelector('span:last-child').textContent = 'Копировать'; }, 1800); } catch { toast('Не удалось скопировать', 'error'); } }, 'cx-code-copy');
        wrap.append(h('div', { class: 'cx-code-block' }, h('div', { class: 'cx-code-heading' }, h('span', { text: match[1] || 'Код' }), copy), h('pre', {}, h('code', { text: code }))));
      } else if (part) wrap.append(h('div', { class: 'cx-prose' }, inlineMarkdown(part.trim())));
    }
    return wrap;
  }
  function drawConversation() {
    if (!alive()) return;
    const nearBottom = s.messages.scrollHeight - s.messages.scrollTop - s.messages.clientHeight < 120;
    const wasEmpty = !s.transcript.children.length;
    const open = new Set([...s.transcript.querySelectorAll('details[open]')].map(e => e.dataset.id));
    const detail = s.detail;
    const items = [];
    if (!detail?.messages?.length && !detail?.events?.length) {
      const existing = managed();
      const suggestions = existing
        ? [['Изменить проект', 'Изучи текущий проект и помоги внести изменение: '], ['Проверить код', 'Проверь код текущего проекта: найди ошибки и предложи исправления.'], ['Спланировать задачу', 'Изучи текущий проект и составь план задачи: ']]
        : [['Создать сайт', 'Создай современный сайт для '], ['Сделать приложение', 'Помоги создать веб-приложение, которое '], ['Спланировать проект', 'Давай спланируем проект. Моя идея: ']];
      items.push(h('div', { class: 'cx-empty' }, brandLogo('cx-empty-logo'), h('p', { class: 'cx-eyebrow', text: existing ? 'Существующий проект · общая рабочая папка' : 'Идея → код → готовый проект' }), h('h2', { text: existing ? 'Продолжим работу с проектом?' : 'Что создадим сегодня?' }), h('p', { class: 'cx-empty-description', text: existing ? `«${project().name}» уже работает. Попросите Codex изучить код, исправить ошибку или подготовить изменения.` : 'Пишите задачу обычными словами. Codex поможет создать проект, изменить код и подготовить его к публикации.' }), h('div', { class: 'cx-suggestions' }, suggestions.map(([label, prompt], index) => button(label, () => { s.input.value = prompt; saveDraft(); resizeInput(); updateSend(); s.input.focus(); }, 'cx-suggestion', ['code', 'check', 'menu'][index])))));
    } else {
      for (const message of detail.messages || []) {
        items.push(h('article', { class: `cx-message cx-message-${message.role === 'user' ? 'user' : 'assistant'}` }, h('div', { class: 'cx-message-label', text: message.role === 'user' ? 'Вы' : message.role === 'system' ? 'Система' : 'Codex' }), textContent(message.text)));
      }
    }
    if (detail?.plan) {
      const steps = Array.isArray(detail.plan) ? detail.plan : detail.plan.steps || detail.plan.plan;
      if (Array.isArray(steps) && steps.length) items.push(h('section', { class: 'cx-plan' }, h('h3', { text: 'План работы' }), ...steps.map(step => h('div', { class: `cx-plan-step ${step.status === 'completed' ? 'is-done' : ''}` }, icon(step.status === 'completed' ? 'check' : step.status === 'in_progress' ? 'pending' : 'circle'), h('span', { text: step.step || step.text || step.title || '' })))));
    }
    if (detail?.events?.length) {
      const events = h('details', { class: 'cx-activity', dataset: { id: 'activity' } }, h('summary', {}, h('span', { class: `cx-status-dot ${running(detail.thread) ? 'is-running' : ''}` }), h('span', { text: `Ход работы · ${detail.events.length}` }), icon('chevron')));
      events.open = open.has('activity') || running(detail.thread);
      const eventsBody = h('div', { class: 'cx-events' });
      for (const [index, event] of detail.events.entries()) {
        const id = `event:${event.id || index}`;
        const row = h('details', { class: `cx-event ${event.status === 'failed' ? 'is-error' : ''}`, dataset: { id } }, h('summary', {}, h('span', { class: 'cx-event-mark' }, icon(event.status === 'failed' ? 'error' : event.status === 'in_progress' || event.status === 'inProgress' || event.status === 'running' ? 'pending' : 'check')), h('span', { text: event.title || event.type || 'Выполнение' }), icon('chevron')));
        row.open = open.has(id);
        row.append(h('pre', { text: displayText(event.text || event.command || event.output || '') || 'Нет дополнительного вывода' }));
        eventsBody.append(row);
      }
      events.append(eventsBody); items.push(events);
    }
    if (detail?.diff) {
      const diff = h('details', { class: 'cx-diff', dataset: { id: 'diff' } }, h('summary', {}, icon('code'), h('span', { text: 'Изменения в файлах' }), icon('chevron')), h('pre', { text: displayText(detail.diff) }));
      diff.open = open.has('diff'); items.push(diff);
    }
    for (const approval of detail?.approvals || []) {
      const allow = button('Разрешить', () => void approve(approval.id, 'accept'), 'cx-primary');
      const decline = button('Отклонить', () => void approve(approval.id, 'decline'), 'cx-secondary');
      allow.disabled = decline.disabled = s.busy;
      items.push(h('section', { class: 'cx-approval', attrs: { role: 'alert' } }, h('h3', { text: 'Codex запрашивает разрешение' }), h('p', { text: approval.text || (approval.kind === 'fileChange' ? 'Изменить файлы проекта' : 'Выполнить команду') }), approval.command && h('pre', { text: displayText(approval.command) }), h('div', { class: 'cx-approval-actions' }, decline, allow)));
    }
    if (running(detail?.thread) && !(detail?.approvals?.length)) items.push(h('div', { class: 'cx-working', attrs: { role: 'status' } }, h('span', { class: 'cx-spinner' }), h('span', { text: 'Codex работает…' })));
    s.transcript.replaceChildren(...items);
    if (nearBottom || wasEmpty) s.messages.scrollTop = s.messages.scrollHeight;
    updateSend(); drawHeader();
  }
  function dialog(title, content) {
    s.modal?.remove();
    const close = () => { s.modal?.remove(); s.modal = null; };
    const wrap = h('div', { class: 'cx-modal-wrap abc-codex-modal', on: { click: event => { if (event.target === wrap) close(); } } }, h('section', { class: 'cx-modal', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': title } }, h('div', { class: 'cx-modal-title' }, h('h2', { text: title }), button('Закрыть', close, 'cx-icon-button', 'close')), content));
    s.modal = wrap; document.body.append(wrap); setTimeout(() => wrap.querySelector('input,button')?.focus()); return close;
  }
  function createProject() {
    if (s.busy) return;
    const input = h('input', { class: 'cx-field', attrs: { type: 'text', placeholder: 'Например, сайт студии', required: true, maxlength: 100, 'aria-label': 'Название проекта' } });
    const error = h('p', { class: 'cx-form-error', attrs: { role: 'alert' } });
    const submit = h('button', { class: 'cx-button cx-primary', attrs: { type: 'submit' }, text: 'Создать проект' });
    const form = h('form', { class: 'cx-form', on: { submit: async event => {
      event.preventDefault(); if (!input.value.trim()) return; submit.disabled = true; error.textContent = '';
      try { const result = await post(`${API}/projects`, { name: input.value.trim() }); if (!alive()) return; s.projects.push(result.project); close(); await selectProject(result.project.id); s.input.focus(); }
      catch (err) { error.textContent = errorText(err); submit.disabled = false; }
    } } }, h('p', { text: 'У каждого проекта свои файлы и история чатов.' }), h('label', { class: 'cx-field-label', text: 'Название проекта' }), input, error, h('div', { class: 'cx-modal-actions' }, submit));
    const close = dialog('Новый проект', form);
  }
  function accountDialog() {
    const body = h('div', { class: 'cx-account-dialog' });
    const connected = s.status?.authenticated;
    body.append(h('p', { text: connected ? 'Аккаунт OpenAI подключён. Можно начинать работу.' : 'Подключите аккаунт OpenAI, чтобы работать с Codex.' }));
    if (s.status?.account?.email) body.append(h('div', { class: 'cx-account-detail' }, h('span', { text: 'Аккаунт' }), h('strong', { text: s.status.account.email })));
    if (s.status?.account?.planType) body.append(h('div', { class: 'cx-account-detail' }, h('span', { text: 'План' }), h('strong', { text: s.status.account.planType })));
    body.append(h('p', { class: 'cx-dialog-hint', text: 'Общее рабочее пространство с Каркас CRM. Личные чаты из приложения Codex сюда не переносятся.' }));
    const result = h('div', { class: 'cx-auth-result', attrs: { role: 'status' } });
    const login = button(connected ? 'Переподключить аккаунт' : 'Подключить OpenAI', async () => {
      login.disabled = true; result.textContent = 'Готовим подключение…';
      try {
        const auth = await post(`${API}/auth/login`); if (!alive()) return;
        const url = safeUrl(auth.authUrl || auth.verificationUrl || auth.verification_url || auth.url);
        result.replaceChildren(h('p', { text: auth.message || 'Откройте страницу входа и завершите подключение аккаунта.' }), url && h('a', { class: 'cx-button cx-primary', text: 'Открыть вход OpenAI', attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } }), (auth.userCode || auth.user_code) && h('code', { class: 'cx-auth-code', text: auth.userCode || auth.user_code }));
        s.authPending = true; schedule(2000);
      } catch (err) { result.textContent = errorText(err); }
      finally { login.disabled = false; }
    }, 'cx-secondary');
    body.append(login, result); dialog('Подключение OpenAI', body);
  }
  async function selectProject(id) {
    if (!alive() || s.busy) return; saveDraft(); s.projectId = id; s.threadId = ''; s.detail = null; s.threads = []; s.signature = ''; remember(); loadDraft(); drawSidebar(); drawHeader(); drawConversation(); clearError();
    const selected = id;
    try { const result = await get(`${API}/threads?projectId=${encodeURIComponent(id)}`); if (!alive() || s.projectId !== selected) return; s.threads = result.threads || []; drawSidebar(); } catch (err) { showError(err); }
    await refreshDeployment();
    schedule();
  }
  async function selectThread(id) {
    if (!alive() || s.busy) return; saveDraft(); s.threadId = id; s.detail = null; s.signature = ''; s.refreshId++; remember(); loadDraft(); clearError(); drawSidebar(); drawConversation(); shell.classList.remove('cx-sidebar-open');
    if (id) { try { await refreshThread(); } catch (err) { showError(err); } }
    if (alive()) { s.input.focus(); schedule(); }
  }
  async function refreshThread() {
    if (!s.threadId) return;
    const id = s.threadId, version = ++s.refreshId;
    const detail = await get(`${API}/threads/${encodeURIComponent(id)}`);
    if (!alive() || id !== s.threadId || version !== s.refreshId) return;
    s.detail = detail;
    const signature = JSON.stringify(detail);
    if (signature !== s.signature) { s.signature = signature; drawConversation(); }
    const idx = s.threads.findIndex(t => t.id === id);
    if (detail.thread) { if (idx >= 0) s.threads[idx] = detail.thread; else s.threads.unshift(detail.thread); drawSidebar(); }
  }
  function setDeployment(id, value, notify = false) {
    const previous = s.deployments.get(id);
    const record = value?.status ? { ...value, url: value.url || previous?.url || null } : null;
    s.deployments.set(id, record);
    if (id === s.projectId) { drawHeader(); updateSend(); }
    const modal = s.publishDialog;
    if (modal?.projectId === id && modal.result.isConnected) showDeployment(modal, record);
    if (notify && previous?.status === 'deploying' && record?.status === 'awaiting_review') toast('Предпросмотр готов. Изменения ждут утверждения');
    if (notify && previous?.status === 'deploying' && record?.status === 'published') toast('Проект опубликован');
    if (notify && previous?.status === 'deploying' && record?.status === 'failed') toast(record.error || 'Публикация не удалась', 'error');
  }
  async function refreshDeployment(id = s.projectId, notify = false) {
    if (!id) return;
    try { const result = await get(`${API}/projects/${encodeURIComponent(id)}/deployment`); if (!alive()) return; setDeployment(id, Object.hasOwn(result, 'deployment') ? result.deployment : result, notify); }
    catch (err) { const modal = s.publishDialog; if (modal?.projectId === id && modal.result.isConnected) modal.result.textContent = `${errorText(err)}. Проверяем состояние публикации…`; }
  }
  function showDeployment(modal, record) {
    if (reviewRequired(modal.projectId)) return showReview(modal, record);
    if (!record) { modal.result.replaceChildren(); modal.button.disabled = false; return; }
    const pending = record.status === 'deploying';
    const phases = { testing: 'Проверка тестов', pushing: 'Отправка в GitHub', autodeploy: 'Ожидание автодеплоя', certificate: 'Проверка HTTPS', verifying: 'Проверка HTTPS', download: 'Загрузка проекта', downloading: 'Загрузка проекта', validating: 'Проверка файлов', preparing: 'Подготовка файлов', packaging: 'Подготовка файлов', uploading: 'Передача проекта', building: 'Сборка приложения', starting: 'Запуск приложения', deploying: 'Публикация', checking: 'Проверка работы', healthcheck: 'Проверка работы' };
    const stage = phases[record.phase || record.stage] || 'Публикация проекта';
    const label = pending ? `${stage}…` : record.status === 'published' || record.status === 'completed' ? 'Проект опубликован' : record.status === 'failed' ? record.error || 'Публикация не удалась' : 'Проект ещё не опубликован';
    const url = safeUrl(record.url);
    const log = typeof record.log === 'string' ? record.log.slice(-16000) : '';
    modal.result.replaceChildren(h('p', { class: record.status === 'failed' ? 'cx-form-error' : '', text: label }), pending && h('div', { class: 'cx-deploy-progress' }, h('span', { class: 'cx-spinner' }), h('span', { text: 'Можно закрыть это окно — публикация продолжится.' })), record.status === 'failed' && log && h('details', { class: 'cx-deploy-log' }, h('summary', { text: 'Лог сборки' }), h('pre', { text: log })), url && h('a', { class: 'cx-deploy-link', attrs: { href: url, target: '_blank', rel: 'noopener noreferrer' } }, h('span', { text: pending || record.status === 'failed' ? 'Открыть опубликованную версию' : url }), icon('external')));
    modal.button.disabled = pending;
    modal.button.querySelector('span:last-child').textContent = pending ? 'Публикуется…' : record.status === 'published' ? 'Обновить публикацию' : 'Опубликовать проект';
  }
  async function refreshStatus() {
    const result = await get(`${API}/status`); if (!alive()) return;
    s.status = result; drawSidebar(); updateSend();
    const previous = s.model.value || read('model');
    s.model.replaceChildren(h('option', { value: '', text: 'Модель по умолчанию' }), ...(result.models || []).map(model => h('option', { value: model.id, text: model.displayName || model.id })));
    if ([...s.model.options].some(option => option.value === previous)) s.model.value = previous;
  }
  function schedule(delay) {
    clearTimeout(s.timer); if (!alive()) return;
    s.timer = setTimeout(async () => {
      if (!alive()) return;
      try {
        if (s.authPending) { const result = await get(`${API}/auth/status`); if (result.authenticated) { s.authPending = false; await refreshStatus(); clearError(); s.modal?.remove(); s.modal = null; toast('OpenAI подключён'); } else if (result.login?.status === 'failed') { s.authPending = false; showError(new Error(result.login.error || 'Подключение не завершено. Повторите вход OpenAI.')); } }
        if (s.projectId && Date.now() - s.deploymentPollAt >= 1800) { s.deploymentPollAt = Date.now(); await refreshDeployment(s.projectId, true); }
        if (s.threadId) { await refreshThread(); clearError(); }
      } catch (err) { showError(err); }
      schedule();
    }, delay ?? (running(s.detail?.thread) || s.authPending ? 1500 : deploying() ? 2000 : 8000));
  }
  async function send() {
    const text = s.input.value.trim(), originalDraft = draftKey(); if (!text || s.busy || running(s.detail?.thread) || !s.status?.authenticated) return;
    s.busy = true; updateSend(); clearError();
    try {
      if (!s.projectId) {
        const result = await post(`${API}/projects`, { name: 'Мой проект' }); if (!alive()) return;
        s.projects.push(result.project); s.projectId = result.project.id; s.threads = [];
      }
      if (!s.threadId) {
        const result = await post(`${API}/threads`, { projectId: s.projectId, title: text.slice(0, 80) }); if (!alive()) return;
        s.threadId = result.thread.id; s.detail = { thread: result.thread, messages: [], events: [], approvals: [] }; s.threads.unshift(result.thread); remember(); saveDraft();
      }
      await post(`${API}/threads/${encodeURIComponent(s.threadId)}/turns`, { text, ...(s.model.value ? { model: s.model.value } : {}), ...(s.effort.value ? { effort: s.effort.value } : {}) });
      if (!alive()) return; s.input.value = ''; saveDraft(); save(originalDraft, ''); resizeInput(); await refreshThread(); s.messages.scrollTop = s.messages.scrollHeight;
    } catch (err) { showError(err); }
    finally { if (alive()) { s.busy = false; drawConversation(); drawSidebar(); schedule(1000); s.input.focus(); } }
  }
  async function stop() {
    if (!s.threadId || s.busy) return; s.busy = true; updateSend();
    try { await post(`${API}/threads/${encodeURIComponent(s.threadId)}/stop`); if (alive()) await refreshThread(); } catch (err) { showError(err); }
    finally { if (alive()) { s.busy = false; drawConversation(); schedule(1000); } }
  }
  async function approve(id, decision) {
    if (s.busy) return; s.busy = true; drawConversation();
    try { await post(`${API}/threads/${encodeURIComponent(s.threadId)}/approvals/${encodeURIComponent(id)}`, { decision }); if (alive()) await refreshThread(); } catch (err) { showError(err); }
    finally { if (alive()) { s.busy = false; drawConversation(); schedule(1000); } }
  }
  async function openPreview(projectId, reviewId) {
    if (!reviewId) return;
    const opened = window.open('about:blank', '_blank');
    if (opened) opened.opener = null;
    try {
      const result = await post(`${API}/projects/${encodeURIComponent(projectId)}/review/open`, { reviewId });
      const url = new URL(result.url);
      const expectedOrigin = projectId === '2a6b2121-0a5e-461b-b2cd-ede69102c2e3' ? 'https://abc-review.5-129-200-77.sslip.io' : 'https://crm-review.5-129-200-77.sslip.io';
      if (url.origin !== expectedOrigin || url.pathname !== '/_review/enter') throw new Error('Неверный адрес предпросмотра');
      if (opened) opened.location.replace(url.href); else location.assign(url.href);
    } catch (err) { opened?.close(); showError(err); }
  }
  async function decideReview(modal, reviewId, action) {
    if (modal.busy || s.deployments.get(modal.projectId)?.status === 'deploying') return;
    modal.busy = true;
    setDeployment(modal.projectId, { ...s.deployments.get(modal.projectId), status: 'deploying', phase: action === 'approve' ? 'deploying' : 'reviewing' });
    try {
      const result = await post(`${API}/projects/${encodeURIComponent(modal.projectId)}/review/${action}`, { reviewId });
      if (alive()) { setDeployment(modal.projectId, result); schedule(1000); }
    } catch (err) { if (alive()) { showError(err); await refreshDeployment(modal.projectId); } }
    finally { modal.busy = false; }
  }
  function showReview(modal, record) {
    const pending = record?.status === 'deploying', review = record?.review;
    const reviewedProject = s.projects.find(item => item.id === modal.projectId);
    const projectName = reviewedProject?.name || 'Проект';
    const ready = review?.status === 'awaiting_review';
    const phases = { preparing: 'Подготовка', downloading: 'Получение изменений', building: 'Сборка проекта', copying_data: 'Подготовка тестовых данных', testing: 'Проверка тестов', preview: 'Запуск предпросмотра', deploying: 'Публикация утверждённой версии', verifying: 'Проверка рабочей версии', reviewing: 'Возврат на доработку' };
    const label = pending ? (phases[record.phase] || 'Подготовка изменений') + '…' : record?.status === 'failed' ? record.error || 'Не удалось подготовить изменения' : ready ? 'Предпросмотр готов. Рабочая версия пока не изменена.' : record?.status === 'published' ? 'Изменения опубликованы для всех пользователей.' : record?.status === 'rejected' ? 'Изменения возвращены на доработку. Рабочая версия не изменена.' : 'Подготовьте закрытый предпросмотр текущих изменений.';
    const files = Array.isArray(review?.files) ? review.files : [];
    const changes = { added: '+', modified: '~', deleted: '−' };
    const fileList = ready && h('details', { class: 'cx-review-files' }, h('summary', { text: `Изменённые файлы · ${files.length}` }), files.length ? h('ul', {}, ...files.slice(0, 100).map(file => h('li', { text: `${changes[file.change] || '~'} ${file.path}` }))) : h('p', { text: 'Исходники совпадают с рабочей версией. Можно проверить сам предпросмотр.' }));
    modal.result.replaceChildren(...[
      h('p', { class: record?.status === 'failed' ? 'cx-form-error' : '', text: label }),
      pending && h('div', { class: 'cx-deploy-progress' }, h('span', { class: 'cx-spinner' }), h('span', { text: 'Можно закрыть окно — процесс продолжится.' })),
      ready && h('p', { class: 'cx-dialog-hint', text: `Версия ${review.id.slice(0, 8)} · ${new Date(review.createdAt).toLocaleString('ru-RU')}` }),
      ready && h('p', { text: 'В предпросмотре используется отдельная копия данных. Изменения записей остаются в ней. Письма, уведомления и внешние интеграции отключены.' }),
      fileList,
      ready && h('div', { class: 'cx-review-actions' },
        button('Открыть предпросмотр', () => void openPreview(modal.projectId, review.id), 'cx-primary', 'external'),
        button('Утвердить и опубликовать', () => void decideReview(modal, review.id, 'approve'), 'cx-primary', 'send'),
        button('Вернуть на доработку', () => void decideReview(modal, review.id, 'reject'), 'cx-button')),
      !pending && record?.approvedBy && h('p', { class: 'cx-dialog-hint', text: `Утвердил @${record.approvedBy}` }),
      record?.status === 'failed' && typeof record.log === 'string' && h('details', { class: 'cx-deploy-log' }, h('summary', { text: 'Журнал проверки' }), h('pre', { text: record.log.slice(-16000) })),
      h('a', { class: 'cx-deploy-link', attrs: { href: safeUrl(reviewedProject?.publication?.url) || 'https://abcofme.ru/', target: '_blank', rel: 'noopener noreferrer' }, text: `Открыть ${projectName}` })].filter(Boolean));
    modal.result.querySelectorAll('button').forEach(button => { button.disabled = pending || modal.busy; });
    modal.button.disabled = pending || modal.busy;
    modal.button.querySelector('span:last-child').textContent = pending ? 'Подготовка…' : ready ? 'Обновить предпросмотр' : 'Подготовить предпросмотр';
  }
  async function publish() {
    if (!s.projectId || s.busy || running(s.detail?.thread)) return;
    const name = project()?.name || 'Проект', projectId = s.projectId, review = reviewRequired(projectId);
    const result = h('div', { class: 'cx-deploy-result', attrs: { role: 'status' } });
    const publishButton = button(review ? 'Подготовить предпросмотр' : 'Опубликовать проект', async () => {
      if (s.deployments.get(projectId)?.status === 'deploying') return;
      setDeployment(projectId, { ...s.deployments.get(projectId), status: 'deploying', phase: 'preparing' });
      try {
        const record = await post(`${API}/projects/${encodeURIComponent(projectId)}/deploy`); if (!alive()) return;
        setDeployment(projectId, record); schedule(2000);
      } catch (err) { if (alive()) { result.textContent = `${errorText(err)}. Проверяем состояние…`; await refreshDeployment(projectId); schedule(2000); } }
    }, 'cx-button');
    const modal = { projectId, result, button: publishButton, busy: false }; s.publishDialog = modal;
    dialog(review ? 'Предпросмотр изменений' : 'Публикация проекта', h('div', { class: 'cx-publish-dialog' },
      h('p', { text: review ? `Изменения «${name}» сначала видят только @key_crp и @ingenfrid. Один из них утверждает проверенную версию для всех пользователей.` : `«${name}»: готовые изменения автоматически проверяются и публикуются после каждой задачи.` }),
      h('p', { class: 'cx-dialog-hint', text: review ? 'После каждой задачи предпросмотр готовится автоматически. Утверждение относится к конкретной версии; последующие изменения нужно проверить заново.' : 'Здесь показан результат выкладки. При ошибке можно повторить попытку.' }),
      result, h('div', { class: 'cx-modal-actions' }, publishButton)));
    showDeployment(modal, s.deployments.get(projectId));
  }



  try {
    const [status, projects] = await Promise.all([get(`${API}/status`), get(`${API}/projects`)]);
    if (!alive()) return;
    s.status = status; s.projects = projects.projects || [];
    const previous = read('model');
    s.model.replaceChildren(h('option', { value: '', text: 'Модель по умолчанию' }), ...(status.models || []).map(model => h('option', { value: model.id, text: model.displayName || model.id })));
    if ([...s.model.options].some(option => option.value === previous)) s.model.value = previous;
    if (!s.projects.some(p => p.id === s.projectId)) { s.projectId = s.projects[0]?.id || ''; s.threadId = ''; }
    if (s.projectId) {
      const result = await get(`${API}/threads?projectId=${encodeURIComponent(s.projectId)}`); if (!alive()) return; s.threads = result.threads || [];
      if (s.threadId && !s.threads.some(t => t.id === s.threadId)) s.threadId = '';
    }
    remember(); loadDraft(); drawSidebar(); drawConversation(); updateSend();
    await refreshDeployment();
    if (s.threadId) await refreshThread();
    if (!s.status.authenticated) { s.banner.className = 'cx-banner'; s.banner.replaceChildren(h('span', { text: 'Подключите OpenAI, чтобы начать работу.' }), button('Подключить', () => accountDialog(), 'cx-banner-action')); s.banner.hidden = false; }
    schedule();
  } catch (err) { showError(err); if (alive()) s.banner.append(button('Повторить подключение', () => void renderCodex(el), 'cx-banner-action')); }
}
