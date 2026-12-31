import ClayText from './components/ClayText';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import TestsTab from './features/tests/TestsTab';
import ProfileProvider from './context/ProfileProvider';
import BackStackProvider from './navigation/BackStackProvider';
import { useBackDepth } from './navigation/backStack';
import { AppNavContext } from './navigation/appNav';
import { opensDayDraft, readDeepLink, readStandLink, tabTarget } from './navigation/routes';
import ScreenState from './components/ScreenState';
import { lazyScreen } from './components/lazyScreen';
import TelegramChrome from './components/TelegramChrome';
import DepthMotion from './components/DepthMotion';
import { useProfile } from './context/profile';
import { useTheme } from './context/theme';
import LoginScreen from './features/auth/LoginScreen';
import useGuide from './features/quest/useStandGuide';
import { readJourney, setJourney } from './features/path/journey';
import { openStand, startsJourney } from './features/auth/standSession';
import { exitFirstRun } from './features/auth/firstRun';
import InstallOffer from './features/install/InstallOffer';
import ReportNotice from './features/reports/ReportNotice';
import BonusToast from './features/bonuses/BonusToast';
import { markInstallOffered, shouldOfferInstall } from './features/install/offerTiming';
import { overviewPath } from './features/diary/useDiary';
import { dayKey } from './features/diary/utils';
import { api, prefetch } from './utils/api';
import { clearLegacySession, clearSession, currentUser, firstRunId, getSession, isMobile, isStandalone, isTelegram, isTestSite, legacySessionToken, onSessionChange, onSessionChangeInAnotherTab, saveSession } from './utils/platform';
import diaryIcon from './assets/navigation/diary-clay.webp';
import testsIcon from './assets/navigation/tests-clay.webp';
import profileIcon from './assets/navigation/profile-clay.webp';
import reportsIcon from './assets/navigation/reports-clay.webp';
import './components/clay-navigation.css';
import { opensTreePreview } from './features/newYear/invite';

const WebApp = window.Telegram.WebApp;
const TreePreview = import.meta.env.BASE_URL !== '/test/' && isTelegram &&
  opensTreePreview(location.search, WebApp.initDataUnsafe?.start_param)
  ? lazyScreen(() => import('./features/newYear/TreePreview')) : null;
const AppearancePicker = lazyScreen(() => import('./features/winter/AppearancePicker'));
const DiaryTour = lazy(() => import('./features/tour/DiaryTour'));
const Psychologist = location.pathname === import.meta.env.BASE_URL + 'psychologist/' ||
  location.pathname === import.meta.env.BASE_URL + 'psychologist/index.html'
  ? lazyScreen(() => import('./features/psychologist/StandCrm.jsx')) : null;
const BillingPage = import.meta.env.BASE_URL === '/test/'
  ? lazyScreen(() => import('./features/billing/BalancePage'))
  : lazyScreen(() => import('./features/billing/BillingPage'));
const PathSheet = lazyScreen(() => import('./features/path/PathSheet'));
const ReceiveGift = import.meta.env.BASE_URL === '/test/' ? null : lazyScreen(() => import('./features/billing/ReceiveGift'));
const loadDiary = () => import('./features/diary/DiaryTab');
const loadProfile = () => import('./features/profile/ProfileTab');
const loadReports = () => import('./features/reports/ReportsTab');

const initialHandoff = isTestSite ? null : readBrowserHandoff();

const TABS = [
  { id: 'tests', label: 'Тесты', icon: testsIcon, Screen: TestsTab },
  { id: 'diary', label: 'Дневник', icon: diaryIcon, Screen: lazy(loadDiary), load: loadDiary },
  { id: 'reports', label: 'Отчёты', icon: reportsIcon, Screen: lazy(loadReports), load: loadReports },
  { id: 'profile', label: firstRunId ? 'Новичок' : 'Я', icon: profileIcon, Screen: lazy(loadProfile), load: loadProfile },
];

// Панели мобильного браузера тоже меняют видимую высоту, но обычно меньше клавиатуры.
const MIN_KEYBOARD_HEIGHT = 120;
const KEYBOARD_INPUT_TYPES = ['text', 'search', 'email', 'password', 'tel', 'url', 'number'];

function isKeyboardInput(el) {
  const isTextField = el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && KEYBOARD_INPUT_TYPES.includes(el.type));
  return isTextField && !el.readOnly && !el.disabled && el.inputMode !== 'none';
}

export default function App() {
  // Сообщаем Telegram, что приложение готово (один раз, а не на каждый рендер)
  useEffect(() => {
    WebApp.ready();
    WebApp.expand();
    // Полный экран только на телефонах: в Telegram на Mac/ПК он прячет кнопку закрытия
    if (['ios', 'android'].includes(WebApp.platform) && WebApp.isVersionAtLeast?.('8.0')) {
      WebApp.requestFullscreen();
    }
  }, []);

  const browserAuth = useBrowserSession();
  if (browserAuth.isRestoring) return <div className="login-screen"><ScreenState loading title={isTestSite ? 'Открываем…' : 'Проверяем вход…'} /></div>;
  if (browserAuth.handoff) return <HandoffScreen {...browserAuth.handoff} />;
  if (!browserAuth.isSignedIn) {
    if (import.meta.env.BASE_URL !== '/test/') return <LoginScreen notice={browserAuth.notice} />;
    if (firstRunId) return <div className="login-screen">
      <ScreenState error title="Не удалось продолжить путь новичка" description={browserAuth.notice}
        onRetry={() => location.reload()} />
      <button className="ui-button ui-button--primary" onClick={exitFirstRun}>Вернуться в свой профиль</button>
    </div>;
    return <div className="login-screen"><ScreenState error
      title={browserAuth.notice || 'Не удалось открыть дневник. Разреши cookie и попробуй снова.'}
      onRetry={() => window.location.reload()} /></div>;
  }

  // Просмотр ёлки по приглашению сам по себе не запускает бесплатный период дневника.
  if (TreePreview) return (
    <BackStackProvider>
      <TelegramChrome hideBrand />
      <TreePreview />
    </BackStackProvider>
  );

  if (Psychologist) return (
    <BackStackProvider key={currentUser()?.id}>
      <TelegramChrome />
      <Psychologist owner={currentUser()?.id} />
    </BackStackProvider>
  );

  return (
    <ProfileProvider key={browserAuth.session?.user.id ?? 'telegram'}>
      <BackStackProvider>
        <DepthMotion />
        <Shell />
      </BackStackProvider>
    </ProfileProvider>
  );
}

function readBrowserHandoff() {
  if (isTelegram) return null;
  const url = new URL(window.location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  const code = params.get('login');
  if (code) url.hash = '';
  if (code || url.searchParams.has('login')) {
    url.searchParams.delete('login');
    window.history.replaceState(null, '', url);
  }
  return code;
}

async function restoreBrowserSession() {
  try {
    const session = await api('/api/auth/session');
    clearLegacySession();
    return session;
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  const token = legacySessionToken();
  if (!token) return null;
  try {
    const session = await api('/api/auth/session/migrate', { method: 'POST', headers: { Authorization: `Session ${token}` } });
    clearLegacySession();
    return session;
  } catch (error) {
    if (error.status !== 401 && error.status !== 403) throw error;
    clearLegacySession();
    // Другая вкладка могла первой перенести тот же токен в cookie.
    return api('/api/auth/session').catch(() => null);
  }
}

function useBrowserSession() {
  const [session, setSession] = useState(getSession);
  const [isRestoring, setIsRestoring] = useState(!isTelegram);
  const [code, setCode] = useState(initialHandoff);
  const [account, setAccount] = useState(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [handoffError, setHandoffError] = useState(null);
  const [notice, setNotice] = useState(null);
  const startup = useRef(null);
  const claiming = useRef(false);

  useEffect(() => {
    if (isTelegram) return;
    let active = true;
    let revision = 0;
    const unsubscribe = onSessionChange(setSession);
    function applySession(promise) {
      const current = ++revision;
      promise.then(next => {
        if (!active || current !== revision) return;
        if (next) saveSession(next, { announce: false });
        else clearSession({ announce: false });
      }).catch(error => {
        if (active && current === revision && !getSession()) {
          setNotice(firstRunId && error.status === 401 ? 'Время действия временного профиля истекло.'
            : isTestSite && error.status === 429 ? error.message : 'Не удалось проверить вход. Проверь интернет и попробуй снова.');
        }
      }).finally(() => { if (active && current === revision) setIsRestoring(false); });
    }
    // Новая сессия создаётся только при открытии приложения.
    startup.current ??= isTestSite ? openStand(api, navigator.locks) : restoreBrowserSession();
    applySession(startup.current);
    const unsubscribeTab = onSessionChangeInAnotherTab(() => {
      clearSession({ announce: false });
      applySession(restoreBrowserSession());
    });
    return () => { active = false; unsubscribe(); unsubscribeTab(); };
  }, []);

  useEffect(() => {
    if (!code || isRestoring) return;
    let active = true;
    api('/api/auth/handoff/preview', { method: 'POST', body: { code } })
      .then(user => { if (active) setAccount(user); })
      .catch(error => { if (active) setHandoffError(error.message); });
    return () => { active = false; };
  }, [code, isRestoring]);

  const confirm = async () => {
    if (!code || !account || claiming.current) return;
    claiming.current = true;
    setIsClaiming(true);
    try {
      const next = await api('/api/auth/handoff/claim', { method: 'POST', body: { code, user_id: account.id } });
      saveSession(next);
      setCode(null);
    } catch (error) {
      setHandoffError(error.message);
    } finally {
      claiming.current = false;
      setIsClaiming(false);
    }
  };

  return {
    session,
    isRestoring,
    isSignedIn: isTelegram || Boolean(session),
    notice,
    handoff: code ? { account, error: handoffError, busy: isClaiming, confirm, cancel: () => setCode(null) } : null,
  };
}

function HandoffScreen({ account, error, busy, confirm, cancel }) {
  if (!account && !error) return <div className="login-screen"><ScreenState loading title="Проверяем ссылку…" /></div>;
  return <div className="login-screen">
    <section className="ui-card ui-stack w-full max-w-sm mx-auto my-auto">
      <h1 className="text-lg font-semibold"><ClayText text="Вход в дневник" /></h1>
      {error ? <p className="ui-secondary" role="alert">{error}</p> : <>
        <p>Открыть дневник аккаунта <strong>{account.first_name || 'Telegram'}{account.username ? ` · @${account.username}` : ''}</strong>?</p>
        <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={confirm}>{busy ? 'Входим…' : 'Подтвердить вход'}</button>
      </>}
      <button type="button" className="ui-button ui-button--quiet" disabled={busy} onClick={cancel}>Отмена</button>
    </section>
  </div>;
}

// Прячем меню, пока экранная клавиатура занимает часть окна. Фокус может остаться после её закрытия.
function useKeyboardOpen() {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (!isMobile) return;
    const viewport = window.visualViewport;
    let lastWidth = window.innerWidth;
    let fullHeight = window.innerHeight;
    let frame = 0;

    const sync = () => {
      const { innerWidth, innerHeight } = window;
      const isEditing = isKeyboardInput(document.activeElement);
      // Некоторые WebView уменьшают всё окно. Сохраняем высоту до этого изменения до поворота или ухода из поля.
      fullHeight = isEditing && innerWidth === lastWidth ? Math.max(fullHeight, innerHeight) : innerHeight;
      lastWidth = innerWidth;
      const visibleHeight = viewport ? viewport.height * viewport.scale : innerHeight;
      setIsOpen(isEditing && fullHeight - visibleHeight >= MIN_KEYBOARD_HEIGHT);
    };

    const scheduleSync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    };
    document.addEventListener('focusin', scheduleSync);
    document.addEventListener('focusout', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    viewport?.addEventListener('resize', scheduleSync);
    scheduleSync();

    return () => {
      document.removeEventListener('focusin', scheduleSync);
      document.removeEventListener('focusout', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      viewport?.removeEventListener('resize', scheduleSync);
      cancelAnimationFrame(frame);
    };
  }, []);
  return isOpen;
}

function pathFromLink(search) {
  const params = new URLSearchParams(search);
  const name = params.get('activity') ?? params.get('demo');
  return ['levels', 'yarn', 'pond', 'pause', 'night', 'track', 'morning', 'steps',
    'quest', 'questions', 'method', 'picker'].includes(name) ? name : null;
}

function Shell() {
  const { profile, profileError, refreshProfile } = useProfile();
  const { preference, today, winter } = useTheme();
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  const [startInDiary] = useState(() => startsJourney(location.search, location.hash, WebApp.initDataUnsafe?.start_param));
  const [journey, showJourney] = useState(() => {
    if (!startInDiary) return false;
    const saved = readJourney();
    if (new URLSearchParams(location.search).get('demo') === 'journey') return true;
    return saved.guideHidden || saved.quest || saved.diaryMode ? 'welcome' : true;
  });
  const [request, setRequest] = useState(() => startInDiary
    ? { tab:journey === true && readJourney().quest?.stage === 'quiz' ? 'tests' : 'diary', id:0, guided:true, date:today, freshDraft:true }
    : isTestSite ? readStandLink(window.location.search)
    : readDeepLink(window.location.search, WebApp.initDataUnsafe?.start_param,
      ['night', 'yarn'].includes(pathFromLink(location.search)) ? 'diary' : 'tests'));
  const [activeTab, setActiveTab] = useState(request.tab);
  // Вкладка загружается при открытии и остаётся смонтированной, чтобы сохранить её состояние.
  const [mountedTabs, setMountedTabs] = useState(() => [request.tab]);
  const [billingPage, setBillingPage] = useState((isTestSite ? ['billing'] : ['billing', 'gifts', 'gift']).includes(request.page) ? request.page : null);
  const [pathPage, setPathPage] = useState(() => !request.page && !journey ? pathFromLink(location.search) : null);
  const [choosingTheme, showThemes] = useState(() => new URLSearchParams(location.search).get('themes') === '1');
  useLayoutEffect(() => {
    const url = new URL(location.href);
    // Снимаем разовые параметры до того, как игра добавит свои экраны в историю.
    url.searchParams.delete('themes');
    if (['yarn', 'night'].includes(url.searchParams.get('activity'))) url.searchParams.delete('activity');
    if (['yarn', 'night', 'journey'].includes(url.searchParams.get('demo'))) url.searchParams.delete('demo');
    if (url.href !== location.href) window.history.replaceState(window.history.state, '', url);
  }, []);
  // Не перекрываем знакомство, игру и переход по прямой ссылке предложением установки.
  const [offerInstall, setIsInstallOfferOpen] = useState(() =>
    !isTestSite && journey === 'welcome' && readJourney().guideHidden && !choosingTheme && shouldOfferInstall());
  const isInstallOfferOpen = offerInstall && !journey && request.id === 0;
  useEffect(() => { if (isInstallOfferOpen) markInstallOffered(); }, [isInstallOfferOpen]);
  const depth = useBackDepth();
  const isKeyboardOpen = useKeyboardOpen();
  // В праздники календарь остаётся частью вкладки дневника, со своим шагом «Назад».
  const winterMonth = !!winter && isMonthOpen;
  const hasOverlay = depth > (winterMonth ? 1 : 0);
  const isNavHidden = hasOverlay || isKeyboardOpen;

  // По прямой ссылке из напоминания загружаем записи одновременно с профилем.
  const [startsWithDiary] = useState(request.tab === 'diary');
  useEffect(() => {
    if (startsWithDiary) prefetch(overviewPath(dayKey(new Date())));
  }, [startsWithDiary]);

  // Бонус за приложение на главном экране: запуск оттуда видит только само приложение
  const isInstallBonusDue = isStandalone && Boolean(profile?.bonuses?.some(b => b.kind === 'install_app' && !b.done));
  useEffect(() => {
    if (isInstallBonusDue) api('/api/bonuses/install', { method: 'POST' }).then(refreshProfile).catch(() => {});
  }, [isInstallBonusDue, refreshProfile]);

  const lightThemeBonusRequest = useRef(false);
  const isLightThemeBonusDue = preference === 'light' && Boolean(profile?.bonuses?.some(b => b.kind === 'light_theme' && !b.done));
  useEffect(() => {
    if (!isLightThemeBonusDue || lightThemeBonusRequest.current) return;
    lightThemeBonusRequest.current = true;
    api('/api/bonuses/light-theme', { method: 'POST' })
      .then(refreshProfile)
      .catch(() => {})
      .finally(() => { lightThemeBonusRequest.current = false; });
  }, [isLightThemeBonusDue, refreshProfile]);

  useEffect(() => {
    // По ссылке из Telegram код вкладки можно загрузить одновременно с профилем.
    TABS.find(tab => tab.id === activeTab)?.load?.().catch(() => {});
  }, [activeTab]);

  // У каждой вкладки своя позиция прокрутки: переход между вкладками её не переносит
  const mainRef = useRef(null);
  const scrollTops = useRef({});

  const selectTab = useCallback((tab, reset = false) => {
    setIsMonthOpen(false);
    const main = mainRef.current;
    if (reset) scrollTops.current[tab] = 0;
    if (tab === activeTab) {
      main?.scrollTo({ top: 0, behavior: reset ? 'instant' : 'smooth' });
      return;
    }
    if (main) scrollTops.current[activeTab] = isMonthOpen ? 0 : main.scrollTop;
    setActiveTab(tab);
    setMountedTabs(tabs => (tabs.includes(tab) ? tabs : [...tabs, tab]));
  }, [activeTab, isMonthOpen]);

  useLayoutEffect(() => {
    if (winterMonth) scrollTops.current.diary = 0;
    if (mainRef.current) mainRef.current.scrollTop = scrollTops.current[activeTab] || 0;
  }, [activeTab, winterMonth]);

  const navigate = useCallback((destination) => {
    if (!destination.guided && destination.tab === 'diary' &&
        (destination.focus || destination.question || destination.compose || destination.topicEntryId || destination.freshDraft)) showJourney(false);
    const target = tabTarget(destination);
    if (target.section || target.showIntro || target.guided || target.journeyReport) scrollTops.current[target.tab] = 0;
    selectTab(target.tab, opensDayDraft(target));
    setRequest(previous => ({
      ...target,
      returnTo: target.page && target.tab !== activeTab ? activeTab : null,
      id: previous.id + 1,
    }));
  }, [selectTab, activeTab]);
  useEffect(() => {
    // Повторная вставка ссылки в открытой вкладке меняет только фрагмент.
    // Браузер в таком случае не запускает обычную загрузку приложения.
    const openInvitation = () => {
      const match = /^#(help|invite)=[A-Za-z0-9_-]{32}$/.exec(location.hash);
      if (!match) return;
      setPathPage(null);
      navigate(match[1] === 'help' ? { tab:'profile', page:'help' } : { tab:'reports', section:'compat' });
    };
    window.addEventListener('hashchange', openInvitation);
    return () => window.removeEventListener('hashchange', openInvitation);
  }, [navigate]);
  const guide = useGuide(today, navigate, journey, showJourney);
  const guideTab = journey !== 'welcome' && guide.run.stage === 'quiz' ? 'tests' : 'diary';
  const openPath = useCallback(name => {
    if (name === 'journey') {
      setPathPage(null);
      setJourney({ guideHidden:false });
      showJourney(true);
      navigate({ tab:guide.run.stage === 'quiz' ? 'tests' : 'diary', guided:true, date:today, freshDraft:true });
    } else setPathPage(name);
  }, [guide.run.stage, navigate, today]);
  const openBilling = useCallback(page => setBillingPage(page === 'gifts' ? 'gifts' : 'billing'), []);
  const nav = useMemo(() => ({ navigate, openBilling, openPath, openThemes: () => showThemes(true) }), [navigate, openBilling, openPath]);

  const requestFor = (tab) => (request.tab === tab ? request : null);
  const openMenuTab = tab => {
    // Возврат через меню не повторяет переход из теста или карты.
    // Черновик ответа остаётся доступен при повторном выборе вопроса.
    if (tab === 'diary' && activeTab !== tab) {
      if (journey === true && ['thought', 'record'].includes(guide.run.stage)) guide.pause();
      if (request.tab === tab && (request.focus || request.question || request.discussion)) return navigate({ tab });
    }
    selectTab(tab);
  };

  return (
    <AppNavContext.Provider value={nav}>
      <TelegramChrome hideBrand={!!winter && !hasOverlay} />
      <div className="app-shell flex flex-col h-full font-sans bg-rose-950 relative">
        {pathPage && profile && <PathSheet key={pathPage} initial={pathPage} sourceNote={journey ? guide?.note : undefined} close={() => openPath(null)} />}
        <main ref={mainRef} data-tab={activeTab} className={`app-main ${isNavHidden ? '' : 'app-main--with-nav'}`}>
          {!profile ? <ScreenState loading={!profileError} error={!!profileError} title={profileError ? 'Не удалось загрузить приложение' : 'Загружаем твои данные…'} onRetry={profileError ? refreshProfile : undefined} /> : <>
          {TABS.filter(tab => mountedTabs.includes(tab.id)).map(({ id, Screen }) => (
            <div key={id} className="flex-1 flex-col" style={{ display: activeTab === id ? 'flex' : 'none' }}>
              <Suspense fallback={<ScreenState loading />}>
                {id === 'diary' ? (
                  <Screen journeyActive={journey === true} guide={journey && guideTab === id ? guide : null}
                    request={requestFor(id)} today={today} winter={winter} isMonthOpen={isMonthOpen} setIsMonthOpen={setIsMonthOpen}
                    active={activeTab === id} covered={!!(pathPage || billingPage || depth)} />
                ) : <Screen request={requestFor(id)} active={activeTab === id}
                    guide={journey && id === 'tests' && guideTab === id ? guide : null} />}
              </Suspense>
            </div>
          ))}
          </>}
        </main>

        {!isNavHidden && (
          <nav aria-label="Главное меню" className="clay-navigation fixed bottom-0 left-0 w-full bg-rose-900 border-t border-[var(--ui-text)]/10 p-2 pb-safe z-50">
            <div className="flex max-w-2xl mx-auto gap-1">
              {TABS.map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => openMenuTab(tab.id)}
                    className={`clay-navigation__item flex-1 flex flex-col items-center justify-center py-2 transition-all duration-300 ${
                      isActive ? 'text-[var(--ui-text)]' : 'text-[var(--ui-muted)] hover:text-[var(--ui-secondary)]'
                    }`}
                  >
                    <img src={tab.icon} className="clay-navigation__icon" width="32" height="32" alt="" draggable="false" />
                    <ClayText className={`text-xs mt-1 ${isActive ? '' : 'opacity-75'}`} text={tab.label} />
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {billingPage && profile && (billingPage === 'gift' && ReceiveGift
          ? <ReceiveGift onBack={() => setBillingPage(null)} />
          : <BillingPage gifts={billingPage !== 'billing'} onBack={() => setBillingPage(null)} />)}
        {profile && !isInstallOfferOpen && <Suspense fallback={null}>
          <DiaryTour key={request.id} profile={profile} tabs={TABS} replay={request.showTour}
            stage={journey === true && !guide.run.resting ? guide.run.stage : null}
            initial={request.id === 0 && startInDiary && journey === true && guide.run.stage === 'start'}
            active={activeTab === 'diary' && !hasOverlay && !pathPage && !billingPage && !choosingTheme && !isMonthOpen} />
        </Suspense>}
        {isInstallOfferOpen && profile && !billingPage && <InstallOffer onClose={() => setIsInstallOfferOpen(false)} />}
        <BonusToast />
        <ReportNotice />
        {choosingTheme && <AppearancePicker close={() => showThemes(false)} />}
      </div>
    </AppNavContext.Provider>
  );
}
