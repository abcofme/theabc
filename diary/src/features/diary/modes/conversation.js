// Один черновик используется редактором, играми и календарём. В постоянном
// хранилище остаётся только текст будущей записи. Реплики живут в этой вкладке.
export function threadKey(owner, key) {
  return 'azbuka-test:conversation:' + owner + ':' + key;
}

export function asEntry({ draft, words }) {
  return [draft, words].filter(Boolean).join('\n\n');
}

function turnOk(turn) {
  return typeof turn?.words === 'string' && typeof turn.reply === 'string' &&
    turn.words.length <= 6000 && turn.reply.length <= 1600;
}

export function resume(raw, text) {
  const empty = { turns: [], draft: '', words: text, remember: false };
  try {
    const saved = raw && JSON.parse(raw);
    if (!Array.isArray(saved?.turns) || !saved.turns.length || !saved.turns.every(turnOk) ||
        typeof saved.draft !== 'string') return empty;
    // Игра может дописать абзац к сохранённому черновику. Если текст
    // полностью заменён в другой вкладке, старую беседу не подмешиваем.
    const { draft, turns, remember } = saved;
    if (draft && text !== draft && !text.startsWith(draft + '\n\n')) return empty;
    return { turns, draft, words: draft ? text.slice(draft.length + 2) : text, remember: remember === true };
  } catch { return empty; }
}

export function edit(state, value, writing) {
  if (writing && state.turns.length) return { ...state, draft: value, words: '' };
  return { ...state, words: value };
}

export function requestFor(state, mode, day, question) {
  return {
    mode, day, question: question || '', words: state.words.trim(),
    draft: state.draft, remember: state.remember,
    history: state.turns.slice(-8).map(({ words, reply }) => ({ words, reply })),
  };
}

export function answered(state, mode, { reply, summary }) {
  const turn = { words: state.words.trim(), reply, mode };
  return { ...state, turns: [...state.turns, turn], draft: summary, words: '' };
}

export function firstMode(value) {
  return ['note', 'chat', 'interview'].includes(value) ? value : 'note';
}
