// Черновик ограничен днём и темой. Лента чата общая для профиля.
export function threadKey(owner, key) {
  return 'azbuka-test:conversation:' + owner + ':' + key;
}

export function asEntry({ draft, outgoing, words }) {
  return [draft, outgoing?.words, words].filter(Boolean).join('\n\n');
}

// Пока идёт запрос, следующая реплика уже может быть в поле ввода.
// Повторная отправка использует тот же идентификатор, в том числе после перезагрузки.
export function beginMessage(state, sentAt, messageId = crypto.randomUUID()) {
  if (state.outgoing) return state;
  return { ...state, outgoing: { words: state.words.trim(), sentAt, messageId }, words: '' };
}

export function restoreMessage({ outgoing, ...state }) {
  if (!outgoing) return state;
  return { ...state, words: asEntry({ outgoing, words: state.words }) };
}

function turnOk(turn) {
  return typeof turn?.words === 'string' && typeof turn.reply === 'string' &&
    turn.words.length <= 6000 && turn.reply.length <= 1600;
}

export function resume(raw, text) {
  const empty = { turns: [], draft: '', words: text, remember: false };
  try {
    const saved = raw && JSON.parse(raw);
    if (!Array.isArray(saved?.turns) || (!saved.turns.length && !saved.outgoing) || !saved.turns.every(turnOk) ||
        typeof saved.draft !== 'string') return empty;
    // Игра может дописать абзац к сохранённому черновику. Если текст
    // полностью заменён в другой вкладке, старую беседу не подмешиваем.
    const { draft, turns, remember, outgoing } = saved;
    if (draft && text !== draft && !text.startsWith(draft + '\n\n')) return empty;
    const words = draft ? text.slice(draft.length + 2) : text;
    const state = { turns, draft, words, remember: remember === true };
    if (Number.isInteger(saved.prepared) && saved.prepared > 0 && saved.prepared <= turns.length) {
      state.prepared = saved.prepared;
    }
    if (outgoing?.messageId && typeof outgoing.words === 'string' &&
        (words === outgoing.words || words.startsWith(outgoing.words + '\n\n'))) {
      return { ...state, outgoing, words: words.slice(outgoing.words.length + 2) };
    }
    return state;
  } catch { return empty; }
}

export function edit(state, value, writing) {
  if (writing && state.turns.length) return { ...state, draft: value, words: state.prepared ? state.words : '' };
  return { ...state, words: value };
}

// В запись идут слова автора с начала этой записи или с момента последней
// правки. Архив, ответы ИИ и ещё не отправленный текст сюда не попадают.
export function storySource({ turns, prepared = 0, draft }) {
  if (!turns.some(t => t.mode === 'chat') || prepared >= turns.length) return null;
  return { draft: prepared ? draft : '', words: turns.slice(prepared).map(t => t.words) };
}

export function preparedStory(state, draft) {
  return { ...state, draft, prepared: state.turns.length };
}

// В черновике могут быть и ответы интервью. В ленте сервера — только чат.
// Одна и та же пара может прийти и из ленты, и из незавершённой записи.
export function timeline(archive, active) {
  const known = new Set(archive.map(t => t.id));
  return [...archive, ...active.filter(t => !t.id || !known.has(t.id))]
    .sort((a, b) => (a.repliedAt || 0) - (b.repliedAt || 0));
}

export function requestFor(state, mode, day, question, history = state.turns) {
  return {
    mode, day, question: question || '', words: (state.outgoing || state).words.trim(),
    ...(state.outgoing?.messageId && mode === 'chat' ? { message_id: state.outgoing.messageId, defer_entry: true } : {}),
    draft: state.draft, remember: state.remember,
    history: history.slice(-8).map(({ words, reply }) => ({ words, reply })),
  };
}

export function answered({ outgoing, ...state }, mode, { reply, summary, turn: stored }, repliedAt = Date.now()) {
  const turn = stored || { words: state.words.trim(), ...outgoing, reply, mode, repliedAt };
  return { ...state, turns: [...state.turns, turn], draft: state.prepared ? state.draft : summary ?? state.draft,
    words: outgoing ? state.words : '' };
}

export function firstMode(value) {
  return ['note', 'chat', 'interview'].includes(value) ? value : 'note';
}
