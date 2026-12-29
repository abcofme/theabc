import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';

export const BackStackContext = createContext({ push: () => () => {}, depth: 0, back: () => {} });

// Сколько страниц и окон открыто поверх вкладок
export const useBackDepth = () => useContext(BackStackContext).depth;
export const useBackStack = () => useContext(BackStackContext);

// Пока active, onBack закрывает этот экран по кнопке «Назад» Telegram
export function useBackHandler(active, onBack, { keepLayout = false } = {}) {
  const { push } = useContext(BackStackContext);
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  });
  // Шапка и нижнее меню зависят от глубины стека. Переключаем их до отрисовки страницы.
  useLayoutEffect(() => {
    if (!active) return;
    return push({ onBack: onBackRef, keepLayout });
  }, [active, push, keepLayout]);
}
