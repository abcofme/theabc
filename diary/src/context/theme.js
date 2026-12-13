import { createContext, useContext } from 'react';

export const ThemeContext = createContext({ theme: 'light', preference: 'light', winter: null, toggleTheme: () => {} });
export const useTheme = () => useContext(ThemeContext);
