import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ThemeContext } from './theme';
import { readTheme, saveTheme, syncTelegramTheme } from '../utils/theme';
import useLocalDay from '../features/diary/useLocalDay';
import { winterForDay } from '../features/winter/winter';

export default function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(() => {
    try { return readTheme(window.localStorage); }
    catch { return 'light'; }
  });
  const today = useLocalDay();
  const winter = useMemo(() => winterForDay(today), [today]);
  const theme = winter?.theme ?? preference;

  // В профиле и для бонусов учитываем только выбор пользователя.
  useLayoutEffect(() => {
    try { saveTheme(window.localStorage, preference); } catch { /* Хранилище может быть заблокировано. */ }
  }, [preference]);

  useLayoutEffect(() => {
    // Окна и вложенные страницы монтируются в body за пределами #root.
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (winter) root.dataset.winter = winter.id;
    else delete root.dataset.winter;
    const colors = getComputedStyle(root);
    syncTelegramTheme(window.Telegram?.WebApp, theme, winter ? {
      background: colors.getPropertyValue('--winter-top').trim(),
      bar: colors.getPropertyValue('--winter-nav').trim(),
    } : undefined);
  }, [theme, winter]);

  const toggleTheme = useCallback(() => setPreference(current => current === 'dark' ? 'light' : 'dark'), []);
  const value = useMemo(() => ({ theme, preference, toggleTheme, today, winter }), [theme, preference, toggleTheme, today, winter]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
