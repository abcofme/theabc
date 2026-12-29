// Вопрос хранится отдельно от слов автора. Без analyze: false сервер может
// запустить платный разбор до того, как человек выбрал его сам.
export function recordBody({ today, note, focus, question, analyze = false }) {
  return {
    date: today,
    text: note.trim(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow',
    analyze,
    ...(focus ? { focus } : { dialogue_question: question }),
  };
}

// При обрыве связи сервер мог успеть сохранить запись. Перед повторной
// отправкой, в том числе после перезагрузки, сверяем день, вопрос и текст.
export async function saveRecord(api, body, started) {
  const { entries } = await api('/api/diary/overview?today=' + body.date + '&timezone=' + encodeURIComponent(body.timezone));
  const found = entries.slice().reverse().find(entry =>
    entry.date === body.date && entry.event === body.text && !entry.reaction &&
    (body.focus
      ? entry.journey?.test_id === body.focus.test_id && entry.journey.question === body.focus.question
      : entry.journey?.dialogue === body.dialogue_question));
  if (found) return found;
  const { entry, analysis_started } = await api('/api/diary', { method: 'POST', body });
  if (analysis_started) started?.();
  return entry;
}
