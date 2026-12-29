import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ThemeContext } from './theme';
import { readTheme, saveTheme, syncTelegramTheme } from '../utils/theme';
import useLocalDay from '../features/diary/useLocalDay';
import { winterForDay } from '../features/winter/winter';
import { previewWinter, readAppearance, saveAppearance } from '../features/winter/appearance';
import RinkTint from '../features/winter/RinkTint';
import standardLogo from '../assets/logo.webp';
import winterLogo from '../assets/winter/logo.webp';

const stand = import.meta.env.BASE_URL === '/test/';

export default function ThemeProvider({ children }) {
  const [appearance, setAppearance] = useState(() => stand ? readAppearance() : 'auto');
  const [baseTheme, setBaseTheme] = useState(() => {
    try { return readTheme(window.localStorage); }
    catch { return 'light'; }
  });
  const today = useLocalDay();
  const winter = useMemo(() => stand ? previewWinter(today, appearance) : winterForDay(today), [today, appearance]);
  const preference = appearance === 'light' || appearance === 'dark' ? appearance : baseTheme;
  const theme = winter?.theme ?? preference;

  // В профиле и для бонусов учитываем только выбор пользователя.
  useLayoutEffect(() => {
    if (stand) return;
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

  const chooseAppearance = useCallback(choice => {
    if (!stand) return;
    saveAppearance(choice);
    setAppearance(choice);
  }, []);
  const toggleTheme = useCallback(() => {
    if (stand) chooseAppearance(preference === 'dark' ? 'light' : 'dark');
    else setBaseTheme(current => current === 'dark' ? 'light' : 'dark');
  }, [chooseAppearance, preference]);
  const value = useMemo(() => ({
    theme, preference, toggleTheme, appearance, chooseAppearance, today, winter, logo: winter ? winterLogo : standardLogo,
  }), [theme, preference, toggleTheme, appearance, chooseAppearance, today, winter]);
  const icon = winter ? 'winter' : 'favicon';
  return (
    <ThemeContext.Provider value={value}>
      {stand && <RinkTint />}
      <link rel="icon" type="image/png" sizes="32x32" href={`${import.meta.env.BASE_URL}icons/${icon}-32.png`} />
      <link rel="icon" type="image/png" sizes="48x48" href={`${import.meta.env.BASE_URL}icons/${icon}-48.png`} />
      {children}
    </ThemeContext.Provider>
  );
}
