import { createContext } from 'react';

// Чат открывается поверх дневника, но показывает ту же обложку и живой календарь.
export const ChatJournal = import.meta.env.BASE_URL === '/test/' ? createContext(null) : null;
