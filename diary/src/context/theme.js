import { createContext, useContext } from 'react';
import logo from '../assets/logo.webp';

export const ThemeContext = createContext({ theme: 'light', preference: 'light', winter: null, logo, toggleTheme: () => {} });
export const useTheme = () => useContext(ThemeContext);
