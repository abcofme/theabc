import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ThemeContext } from './theme';
import { demoStep } from '../features/guide/mode';
import { readTheme, saveTheme, syncTelegramTheme } from '../utils/theme';
import useLocalDay from '../features/diary/useLocalDay';
import { winterForDay } from '../features/winter/winter';
import standardLogo from '../assets/logo.webp';
import winterLogo from '../assets/winter/logo.webp';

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
    if (demoStep) return;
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
  const value = useMemo(() => ({
    theme, preference, toggleTheme, today, winter, logo: winter ? winterLogo : standardLogo,
  }), [theme, preference, toggleTheme, today, winter]);
  const icon = winter ? 'winter' : 'favicon';
  return (
    <ThemeContext.Provider value={value}>
      <link rel="icon" type="image/png" sizes="32x32" href={`/icons/${icon}-32.png`} />
      <link rel="icon" type="image/png" sizes="48x48" href={`/icons/${icon}-48.png`} />
      {children}
    </ThemeContext.Provider>
  );
}
