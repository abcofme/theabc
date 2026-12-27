// Первый тест даёт фиксированный бонус, его ответы не переносятся.
export function leavesForAnswers(bonus, answers) {
  if (!bonus || bonus.first_test) return 0;
  return Math.floor((bonus.carried_answers + answers) / bonus.answers_per_leaf);
}

export function availableLeaves(pending) {
  const test = pending.find(step => step.test_id);
  if (test?.first_test) return null;
  // Каждый тест показывает бонус, если пройти его следующим. В общей сумме
  // перенос из предыдущего теста учитывается только один раз.
  let answers = 0;
  let other = 0;
  for (const step of pending) {
    if (step.test_id) answers += step.question_count;
    else other += step.amount;
  }
  return other + leavesForAnswers(test, answers);
}
