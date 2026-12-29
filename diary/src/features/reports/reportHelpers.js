import { addDays, format, parseISO } from 'date-fns';
import { analysisTestProgress } from '../../context/profile.js';

// Меньше записей — отчет получается неточным
export const FEW_ENTRIES = 5;

// Записи считаются новыми со следующего дня после отчета: день записи хранится без времени
// created_at приходит с сервера в UTC без суффикса. Календарные
// даты дневника уже локальные, их не переводим в другой часовой пояс.
export function reportDate(iso, localize = import.meta.env?.BASE_URL === '/test/') {
  if (!localize || typeof iso !== 'string' || iso.length <= 10) return iso;
  const stamp = /(?:Z|[+-]\d\d:\d\d)$/i.test(iso) ? iso : iso + 'Z';
  return format(parseISO(stamp), 'yyyy-MM-dd');
}

export const newEntriesStart = createdAt => format(addDays(parseISO(String(reportDate(createdAt)).slice(0, 10)), 1), 'yyyy-MM-dd');

// Насколько полным будет отчет по числу записей: 0 — записей нет, 4 — их много
export function entriesLevel(count) {
  if (!count) return 0;
  if (count < FEW_ENTRIES) return 1;
  if (count < 15) return 2;
  if (count < 30) return 3;
  return 4;
}

// Первый абзац отчета без разметки — для превью
export function reportExcerpt(content = '', limit = 180) {
  const withoutCode = String(content).replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, '');
  const paragraph = withoutCode.split(/\n\s*\n/).map(block => block.trim())
    .find(block => block && !/^(#|`{3,}|~{3,}|[-*_]{3,}$)/.test(block)) || '';
  const plain = paragraph
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > limit ? `${plain.slice(0, limit).replace(/\s+\S*$/, '')}…` : plain;
}

// Почему новый отчёт пока недоступен и куда вести пользователя. null — доступен.
export function reportLock(profile) {
  if (!profile) return null;
  const { covered, total, nextCategory } = analysisTestProgress(profile);
  if (total === 0 || covered < total) {
    return {
      label: 'Нужны результаты тестов',
      text: 'Пройди хотя бы по одному тесту в каждой категории, чтобы сформировать отчёт.',
      progress: covered ? `Пройдено категорий — ${covered} из ${total}.` : '',
      action: covered && nextCategory ? `Открыть «${nextCategory}»` : 'Выбрать тест',
      target: covered && nextCategory ? { tab: 'tests', category: nextCategory } : { tab: 'tests' },
    };
  }
  return null;
}
