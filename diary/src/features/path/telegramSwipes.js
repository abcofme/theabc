// Telegram распознаёт свайп раньше первого движения фигуры или нити. Отключаем
// сворачивание до касания и только если оно было доступно до игры.
export function holdVerticalSwipes(webApp) {
  if (!webApp?.isVersionAtLeast?.('7.7') || !webApp.isVerticalSwipesEnabled ||
      typeof webApp.disableVerticalSwipes !== 'function' || typeof webApp.enableVerticalSwipes !== 'function') return;

  webApp.disableVerticalSwipes();
  return () => webApp.enableVerticalSwipes();
}
