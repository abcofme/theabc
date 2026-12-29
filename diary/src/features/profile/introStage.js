// Ответ учитывается после завершения разбора. День сравниваем в часовом поясе устройства.
export function introStage(profile, today, skipped, resume) {
  const { first_answer_at: firstAnswer, has_entry: hasEntry } = profile.intro;
  const hasTest = profile.passed_tests > 0;
  if (skipped) return 'skipped';
  if (hasTest && firstAnswer) {
    const date = new Date(firstAnswer);
    const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    if (key < today) return 'active';
    return 'answered';
  }
  if (hasTest) return 'tested';
  if (resume) return 'resume';
  return hasEntry ? 'saved' : 'new';
}
