import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ProfileContext } from './profile';
import { api, setFreeAccess } from '../utils/api';
import { isTestSite } from '../utils/platform';

const WebApp = window.Telegram.WebApp;

const PORTRAIT_POLL_INTERVAL = 3000;
// Портрет строится до пары минут; дольше — считаем, что не вышло (деньги бэкенд вернёт сам)
const PORTRAIT_POLL_TIMEOUT = 180000;

// Один источник правды о пользователе для всех вкладок: доступ, баланс, тесты, портрет.
// Обновляется, когда что-то его меняет (тест, портрет — вызывают refreshProfile)
// и когда пользователь возвращается в приложение, например после оплаты в ЮKassa
export default function ProfileProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [isStartingPortrait, setIsStartingPortrait] = useState(false);
  const portraitRequest = useRef(false);
  const profileRequests = useRef({ started: 0, applied: 0 });
  const [portraitJob, setPortraitJob] = useState(null); // { since, previous } — пока строится портрет

  const refreshProfile = useCallback(() => {
    const requests = profileRequests.current;
    const request = ++requests.started;
    return api(isTestSite ? '/api/test-profile' : '/api/profile')
      .then(data => {
        if (request > requests.applied) {
          requests.applied = request;
          setFreeAccess(data.free_access);
          setProfile(data);
          setProfileError(null);
        }
        return data;
      })
      .catch(err => {
        if (request === requests.started) setProfileError(err);
        console.error(err);
        return null;
      });
  }, []);

  useEffect(() => {
    refreshProfile();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshProfile();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshProfile]);

  // Остаток срока считает сервер. Часы устройства могут отличаться, а вкладка
  // может оставаться открытой до конца периода без смены видимости.
  useEffect(() => {
    if (!profile?.free_access || !Number.isFinite(profile.free_access_remaining_ms)) return;
    let live = true;
    const update = async () => {
      const fresh = await refreshProfile();
      if (live && !fresh) timer = setTimeout(update, 30000);
    };
    let timer = setTimeout(update, profile.free_access_remaining_ms + 500);
    return () => { live = false; clearTimeout(timer); };
  }, [profile, refreshProfile]);

  // Запись и ответ дневника меняют баланс и могут принести бонус за первый шаг
  useEffect(() => {
    const events = ['diary:changed', 'diary:answered'];
    events.forEach(name => window.addEventListener(name, refreshProfile));
    return () => events.forEach(name => window.removeEventListener(name, refreshProfile));
  }, [refreshProfile]);

  // Запуск генерации портрета. Ошибку (например, 402 — не хватает баланса) получает вызывающий
  const generatePortrait = useCallback(async () => {
    if (portraitRequest.current || portraitJob) return;
    portraitRequest.current = true;
    setIsStartingPortrait(true);
    try {
      await api('/api/portrait/generate', { method: 'POST' });
      setPortraitJob({ since: Date.now(), previous: profile?.portrait?.updated_at ?? null });
      refreshProfile();
    } finally {
      portraitRequest.current = false;
      setIsStartingPortrait(false);
    }
  }, [profile, portraitJob, refreshProfile]);

  const jobRef = useRef(portraitJob);
  useEffect(() => { jobRef.current = portraitJob; }, [portraitJob]);

  useEffect(() => {
    if (!portraitJob) return;
    const interval = setInterval(async () => {
      const job = jobRef.current;
      if (!job) return;
      const data = await refreshProfile();
      if (!data || jobRef.current !== job) return;
      if (data.portrait && data.portrait.updated_at !== job.previous) {
        setPortraitJob(null);
        WebApp.HapticFeedback?.notificationOccurred('success');
      } else if (Date.now() - job.since > PORTRAIT_POLL_TIMEOUT) {
        setPortraitJob(null);
        WebApp.showAlert('Портрет не удалось сформировать. Попробуйте ещё раз чуть позже.');
      }
    }, PORTRAIT_POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [portraitJob, refreshProfile]);

  const value = useMemo(() => ({
    profile,
    profileError,
    refreshProfile,
    isPremium: profile?.access_level === 'Premium' || !!profile?.free_access,
    generatePortrait,
    isGeneratingPortrait: !!portraitJob || isStartingPortrait,
  }), [profile, profileError, refreshProfile, generatePortrait, portraitJob, isStartingPortrait]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}
