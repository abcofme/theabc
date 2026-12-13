import { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import ClayText from './ClayText';
import { ArrowLeft } from './ClayIcon';
import logo from '../assets/logo.webp';
import { useBackStack } from '../navigation/backStack';
import { useTheme } from '../context/theme';
import { syncTelegramTheme } from '../utils/theme';
import { isTelegram } from '../utils/platform';

const WebApp = window.Telegram.WebApp;
const events = ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged'];

// Шапка находится между нативными кнопками Telegram, а экраны начинаются под ней.
// В браузере кнопок Telegram нет: шапка своя, с кнопкой «Назад», пока открыт экран поверх вкладок
export default function TelegramChrome({ winterId }) {
  const { theme } = useTheme();
  useLayoutEffect(() => {
    if (!winterId) return;
    const shell = document.querySelector('.app-shell');
    const colors = getComputedStyle(shell);
    const background = colors.getPropertyValue('--winter-top').trim();
    const bar = colors.getPropertyValue('--winter-nav').trim();
    const root = document.getElementById('root');
    root.style.background = background;
    syncTelegramTheme(WebApp, theme, { background, bar });
    return () => {
      root.style.removeProperty('background');
      syncTelegramTheme(WebApp, theme);
    };
  }, [winterId, theme]);
  if (!isTelegram) return winterId ? null : <BrowserChrome />;
  return <TelegramHeader hideBrand={!!winterId} />;
}

function Brand() {
  return (
    <div className="telegram-brand" aria-label="Азбука Я">
      <img src={logo} alt="" width="32" height="32" draggable="false" />
      <ClayText text="Азбука Я" aria-hidden="true" />
    </div>
  );
}

function BrowserChrome() {
  const { depth, back } = useBackStack();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.browserChrome = 'true';
    return () => { delete root.dataset.browserChrome; };
  }, []);

  return createPortal(
    <>
      <Brand />
      {depth > 0 && (
        <button type="button" onClick={back} aria-label="Назад" className="browser-back ui-icon-button">
          <ArrowLeft size={24} />
        </button>
      )}
    </>,
    document.body,
  );
}

function TelegramHeader({ hideBrand }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const sync = () => {
      const mobile = ['android', 'ios'].includes(WebApp.platform);
      root.dataset.telegramFullscreen = String(mobile && (WebApp.isFullscreen || WebApp.contentSafeAreaInset?.top > 0));
      for (const [kind, insets] of [['safe', WebApp.safeAreaInset], ['content-safe', WebApp.contentSafeAreaInset]]) {
        for (const side of ['top', 'bottom', 'left', 'right']) {
          const value = insets?.[side];
          if (Number.isFinite(value)) root.style.setProperty(`--app-${kind}-${side}`, `${Math.max(0, value)}px`);
        }
      }
    };
    sync();
    events.forEach(event => WebApp.onEvent?.(event, sync));
    return () => {
      events.forEach(event => WebApp.offEvent?.(event, sync));
      delete root.dataset.telegramFullscreen;
      for (const kind of ['safe', 'content-safe']) {
        for (const side of ['top', 'bottom', 'left', 'right']) root.style.removeProperty(`--app-${kind}-${side}`);
      }
    };
  }, []);

  return hideBrand ? null : createPortal(<Brand />, document.body);
}
