import { isMobile, isStandalone, isTelegram } from '../../utils/platform';

const OFFERED_KEY = 'azbuka-install-offered';

// Один раз при обычном входе в дневник с телефона. Установка всегда доступна в профиле.
export function shouldOfferInstall() {
  if (isTelegram || isStandalone || !isMobile) return false;
  try { return !localStorage.getItem(OFFERED_KEY); } catch { return false; }
}

export function markInstallOffered() {
  try { localStorage.setItem(OFFERED_KEY, '1'); } catch { /* без хранилища предложим еще раз — не страшно */ }
}
