// В старых записях событие и реакция хранятся отдельно. Дополнения уже
// объединены сервером, а пустая строка внутри них может быть обычным абзацем.
export function additionContext({ event, reaction, addition }) {
  return {
    original: [event, reaction].map(part => part?.trim()).filter(Boolean).join('\n\n'),
    previous: addition?.trim() || '',
  };
}

// Сервер считает символы Unicode и вставляет два перевода строки между дополнениями.
export function additionSpace(previous, text) {
  const capacity = Math.min(12000, 24000 - (previous ? Array.from(previous).length + 2 : 0));
  return Math.max(0, capacity) - Array.from(text.trim()).length;
}
