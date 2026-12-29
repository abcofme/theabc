// Вопрос хранится отдельно от слов автора. Без analyze: false сервер может
// запустить платный разбор до того, как человек выбрал его сам.
export function recordBody({ today, note, focus, question, runId, analyze = false }) {
  return {
    date: today,
    text: note.trim(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Moscow',
    analyze,
    ...(runId && { guide_run:runId }),
    ...(focus ? { focus } : { dialogue_question: question }),
  };
}

// При обрыве связи сервер мог успеть сохранить запись. Перед повторной
// отправкой, в том числе после перезагрузки, сверяем день, вопрос и текст.
async function legacyRecord(api, body) {
  const { entries } = await api('/api/diary/overview?today=' + body.date + '&timezone=' + encodeURIComponent(body.timezone));
  const found = entries.slice().reverse().find(entry =>
    entry.date === body.date && entry.event === body.text && !entry.reaction &&
    (body.focus
      ? entry.journey?.test_id === body.focus.test_id && entry.journey.question === body.focus.question
      : entry.journey?.dialogue === body.dialogue_question));
  return found;
}

export async function saveRecord(api, body, started) {
  // У новых прохождений ключ повтора сверяется на сервере до запуска разбора.
  if (!body.guide_run) {
    const found = await legacyRecord(api, body);
    if (found) return found;
  }
  const { entry, analysis_started } = await api('/api/diary', { method: 'POST', body });
  if (analysis_started) started?.();
  return entry;
}
