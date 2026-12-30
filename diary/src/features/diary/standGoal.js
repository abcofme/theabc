import { analysisTestProgress } from '../../context/profile.js';
import { FEW_ENTRIES, reportLock } from '../reports/reportHelpers.js';

export function reportGoal(profile, week, premium = false) {
  const tests = analysisTestProgress(profile ?? {});
  const lock = reportLock(profile);
  const price = premium || profile?.free_access ? 0 : profile?.prices?.report;
  const balance = profile?.balance;
  const missing = price === 0 ? 0 : Number.isFinite(price) && Number.isFinite(balance) ? Math.max(price - balance, 0) : null;
  const available = !!profile && !lock && week.length > 0 && missing === 0;
  const remaining = Math.max(0, FEW_ENTRIES - week.length);
  const status = !week.length ? 'Добавить запись' : lock ? 'Категории · ' + tests.covered + '/' + tests.total
    : missing === null ? 'Проверить баланс' : missing ? 'Не хватает листиков · ' + missing : 'Можно собрать';
  return { tests, lock, price, balance, missing, available, remaining, status };
}

export function selectedGoal(types, id) {
  const goals = types.filter(type => type.id !== 'values');
  return goals.find(type => type.id === id) ?? goals.find(type => type.id === 'effective_reactions') ?? goals[0];
}
