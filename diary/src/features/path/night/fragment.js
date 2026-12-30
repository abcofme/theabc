// У фрагмента игры храним только границы в общем тексте и номер готового шага.
// После одной правки сдвигаем их по неизменным началу и концу черновика.
export function readMarkedDraft(raw) {
  if (!raw || !raw.includes('"night":')) return null;
  try {
    const data = JSON.parse(raw);
    const { text, night } = data;
    if (typeof text !== 'string' || !night) return null;
    const { from, to } = night;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from >= to || to > text.length) return null;
    return data;
  } catch {
    return null;
  }
}

export function reviseNight(raw, next) {
  const saved = readMarkedDraft(raw);
  if (!saved) return null;
  const { text, night } = saved;
  if (text === next) return night;
  const { from, to } = night;
  const found = next.indexOf(text.slice(from, to));
  if (found >= 0) return { ...night, from:found, to:found + to - from };
  const delta = next.length - text.length;
  let left = 0, right = text.length;
  while (left < text.length && text[left] === next[left]) left++;
  while (right > left && right + delta > left && text[right - 1] === next[right + delta - 1]) right--;

  // Общая буква или точка после замены всего рассказа — не продолжение игры.
  const before = text.slice(from, Math.min(to, left));
  const after = text.slice(Math.max(from, right), to);
  if (!/[\p{L}\p{N}]{2}|\p{S}/u.test(before + ' ' + after)) return null;
  return {
    ...night,
    from: before ? from : to - after.length + delta,
    to: after ? to + delta : from + before.length,
  };
}
