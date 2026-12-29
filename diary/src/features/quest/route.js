// В постоянном прогрессе нет ни свободного текста, ни отметок приоритета.
// Вопрос приходит из каталога. Содержимое записи читаем только из дневника.
export const stages = ['start','thought','pause','insight','quiz','record','answer','step','return','week'];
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

// Сравниваем только явно отмеченные приоритеты из доступной недели.
export function compareRows(rows, id) {
  const marked = rows.filter(r => r.value);
  const own = marked.find(r => r.id === id);
  const pair = own?.topic && marked.find(r => r.id !== id && normalize(r.topic) === normalize(own.topic));
  return { own, pair, count: marked.length, same: !!pair && normalize(pair.value) === normalize(own.value) };
}

export function contrast(before, after) {
  if (after === before) return 'Пока без перемен. Какую мысль хочется проверить?';
  return after < before ? 'При мысли о шаге стало спокойнее.' : 'Напряжение выросло. Можно сделать паузу.';
}

export const themes = [
  { title: 'Стресс', prompt: 'Что тебя напрягает?', cue: 'Что сейчас в твоих силах?' },
  { title: 'Не спится', prompt: 'Что не даёт уснуть?', cue: 'Что подождёт до утра?' },
  { title: 'Нет сил', prompt: 'Что забрало силы?', cue: 'На что хочется сберечь силы?' },
  { title: 'Мысли по кругу', prompt: 'Что крутится в голове?', cue: 'Где факты, а где догадки?' },
];

// Короткая цитата из личного ответа. Не пересказываем оценку и не
// сокращаем уточнения или сообщения, для которых разбор не проводился.
export function firstInsight(entry) {
  if (entry?.portrait_match_score == null || entry.portrait_match_score < 0) return '';
  const sections = (entry.portrait_match_explanation || '').split(/^#{1,4}\s+/m);
  const mirror = sections.find(s => /^зеркало\s*:?\s*\n/iu.test(s));
  if (!mirror) return '';
  const text = mirror.slice(mirror.indexOf('\n') + 1).trim().split(/\n\s*\n/)[0]
    .replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= 225) return text;
  const first = text.match(/^.{20,222}?[.!?…](?=\s)/u)?.[0];
  return first || text.slice(0, 222).replace(/\s+\S*$/, '') + '…';
}
