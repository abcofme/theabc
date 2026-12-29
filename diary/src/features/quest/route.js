// В постоянном прогрессе нет ни свободного текста, ни отметок приоритета.
// Вопрос приходит из каталога. Содержимое записи читаем только из дневника.
export const stages = ['start','thought','pause','insight','quiz','record','step','return','week'];
export const levels = { start: 0, thought: 1, pause: 1, insight: 1, quiz: 2, record: 3, step: 4, return: 4, week: 5 };

export function newRun() {
  return { runId: crypto.randomUUID(), stage: 'start' };
}

export function resumeRun(run) {
  if (!run?.runId || !stages.includes(run.stage)) return newRun();
  if (run.stage !== 'start' && ![0,1,2,3].includes(run.concern)) return newRun();
  return run;
}

export function noteKey(owner, runId) {
  return 'azbuka-test:thought:' + owner + ':' + runId;
}

export function readNote(key) {
  try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
}

export function writeNote(key, text) {
  try {
    if (text) sessionStorage.setItem(key, text);
    else sessionStorage.removeItem(key);
    return true;
  } catch { return false; }
}

const normalize = s => (s || '').trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ');

// Первый абзац готового отчёта. Отображается как обычный текст, без Markdown.
export function reportLead(content) {
  const paragraph = content.split(/\n\s*\n/).find(p => p.trim() && !p.startsWith('#'));
  return paragraph?.replace(/\\(.)/g, '$1') || 'Посмотри, что было важнее всего за неделю.';
}

// Сравниваем только явно отмеченные приоритеты из доступной недели.
export function compareRows(rows, id) {
  const marked = rows.filter(r => r.value);
  const own = marked.find(r => r.id === id);
  const pair = own?.topic && marked.find(r => r.id !== id && normalize(r.topic) === normalize(own.topic));
  return { own, pair, count: marked.length, same: !!pair && normalize(pair.value) === normalize(own.value) };
}

export function contrast(before, after) {
  if (after === before) return 'Пока без перемен. Какую мысль хочется проверить?';
  return after < before ? 'Стало чуть спокойнее. Что помогло?' : 'Напряжение выросло. Можно сделать паузу.';
}

export const themes = [
  { title: 'Стресс', prompt: 'Что тебя напрягает?', example: 'Слишком много дел…', cue: 'Что сейчас в твоих силах?' },
  { title: 'Не спится', prompt: 'Что не даёт уснуть?', example: 'Думаю о завтрашней встрече…', cue: 'Что подождёт до утра?' },
  { title: 'Нет сил', prompt: 'Что забрало силы?', example: 'После работы всё ещё думаю о чате…', cue: 'На что хочется сберечь силы?' },
  { title: 'Мысли по кругу', prompt: 'Что крутится в голове?', example: 'Снова вспоминаю наш разговор…', cue: 'Где факты, а где догадки?' },
];
