import { entryDraftKey, readDraft, readTextDraft, saveTextDraft } from '../../diary/drafts.js';
import { readMarkedDraft } from './fragment.js';
import { promptFor } from './story.js';
import { lineActions } from './lineStory.js';

// Сначала оставляем прежние номера готовых фраз из «Пар».
const steps = () => promptFor(2).choices.map(([, text]) => text).concat(lineActions);

// Игра уже перенесла текст в дневник. Если в другой вкладке его успели
// заменить, не помечаем произвольный черновик как вечерний.
export function markNightDraft(owner, day, story, action = '') {
  if (!owner || !story?.trim()) return false;
  const key = entryDraftKey(day);
  const text = readDraft(owner, key);
  const part = story.trim();
  const from = ('\n\n' + text + '\n\n').lastIndexOf('\n\n' + part + '\n\n');
  if (from < 0) return false;
  const night = { from, to:from + part.length, step:part.includes(action) ? steps().indexOf(action) : -1 };
  return saveTextDraft(owner, key, JSON.stringify({ text, night }));
}

export function nightForEntry(owner, day, key, text) {
  if (!owner || key !== entryDraftKey(day)) return null;
  const saved = readMarkedDraft(readTextDraft(owner, key));
  if (!saved || saved.text.trim() !== text.trim()) return null;
  const { from, to, step } = saved.night;
  const action = Number.isInteger(step) && steps()[step];
  // После правки или удаления готового варианта не копируем в историю личный текст.
  return { night:true, nightAction:action && saved.text.slice(from, to).includes(action) ? action : '' };
}
