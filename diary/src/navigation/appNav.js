import { createContext, useCallback, useContext } from 'react';

import { useProfile } from '../context/profile';

const WebApp = window.Telegram.WebApp;

// navigate({ tab, page, report }) — открыть вкладку и экран на ней; openBilling — страница подписки и баланса
export const AppNavContext = createContext({ navigate: () => {}, openBilling: () => {} });

export const useAppNav = () => useContext(AppNavContext);

// Не хватило баланса (402) — ведём на страницу подписки и баланса. Иначе показываем message,
// а без него — текст ошибки от бэкенда
export function useErrorHandler() {
  const { openBilling, navigate } = useAppNav();
  const bonusesOnly = useProfile().profile?.payments_enabled === false;
  return useCallback((err, message) => {
    if (err?.status === 402 && bonusesOnly) navigate({ tab: 'profile', page: 'bonuses' });
    else if (err?.status === 402) openBilling();
    else WebApp.showAlert(message || err?.message || 'Что-то пошло не так. Попробуйте ещё раз.');
  }, [openBilling, bonusesOnly, navigate]);
}
