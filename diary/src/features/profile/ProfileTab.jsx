import ClayText from '../../components/ClayText';
import { Fragment, useRef, useState } from 'react';
import { WinterHeader } from '../winter/WinterDecor';
import { appearanceNames } from '../winter/appearance';
import { User, Sparkles, BalanceLeaf, Bell, FileText, Shield, ChevronRight, Users, Leaf, Download, ArrowRight, MessageCircle } from '../../components/ClayIcon';
import Avatar from '../../components/Avatar';
import Switch from '../../components/Switch';
import Page from '../../components/Page';
import { lazyScreen } from '../../components/lazyScreen';
import InstallPage from '../install/InstallPage';
import BonusesSection from '../bonuses/BonusesSection';
import { giftOffers } from '../billing/giftPricing';
import giftParcel from '../billing/new-year-parcel.webp';
import premiumStar from '../../assets/ember/star.webp';
import { ContactInformation } from '../legal/ServiceInformation';
import ProfileTile from './ProfileTile';
import { profileSection } from '../../navigation/routes';
import { useProfile } from '../../context/profile';
import { useAppNav, useErrorHandler } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { withStandLock } from '../auth/standSession';
import { formatLeaves } from '../diary/utils';
import { clearSession, currentUser, saveSession, isStandalone, isTelegram, isTestSite } from '../../utils/platform';
import { useTheme } from '../../context/theme';
import './profile-header.css';
import './gift-banner.css';

const WebApp = window.Telegram.WebApp;
const ReferralPage = lazyScreen(() => import('../referrals/ReferralCabinet'));
const AdminPanel = lazyScreen(() => import('../admin/AdminPanel'));
const Meetings = lazyScreen(() => import('../psychologist/Meetings'));
const OfferPage = import.meta.env.BASE_URL === '/test/' ? null : lazyScreen(() => import('../legal/OfferPage'));
const PortraitPage = lazyScreen(() => import('./PortraitPage'));
const ProfileHome = lazyScreen(() => import('./IntroHome'));
const FirstRun = import.meta.env.BASE_URL === '/test/' ? lazyScreen(() => import('./FirstRun')) : null;
// Тот же дневник в браузере: адрес сайта, с которого открыт мини-апп
const SITE_URL = isTestSite ? window.location.origin + '/test/' : window.location.origin;
const SITE_HOST = window.location.host;

function accessLabel(isPremium) {
  return isTestSite ? 'Баланс' : isPremium ? 'Подписка' : 'Подписка и баланс';
}

function subscriptionHint(profile) {
  const paid = profile.access_level === 'Premium';
  const until = paid ? profile.access_expires_at : profile.free_access_until;
  if (!until) return paid ? 'Premium активен' : 'Баланс расходуется по мере использования';
  return `${paid ? 'Premium' : 'Бесплатно'} до ${new Date(until).toLocaleDateString('ru-RU')}`;
}

function GiftBanner({ profile }) {
  const { theme } = useTheme();
  const { openBilling } = useAppNav();
  const discount = profile.free_access ? 0 : Math.max(0, ...giftOffers(profile).map(offer => offer.discount));
  const caption = discount > 0 ? `В подарок со скидкой до ${discount}%` : 'Для тех, кто тебе дорог';
  return (
    <button className="gift-banner" type="button" aria-label="Подарить Premium" aria-description={caption}
      onClick={() => openBilling('gifts')}>
      <ClayText className="gift-banner__title" text="Premium" inverse={theme === 'dark'} />
      <span className="gift-banner__benefit">{caption}</span>
      <span className="gift-banner__action">Подарить <ArrowRight size={18} /></span>
      <img className="gift-banner__parcel" src={giftParcel} width="440" height="440" alt="" draggable="false" />
    </button>
  );
}

function MenuRow({ icon: Icon, label, hint, onClick, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className="w-full flex items-center gap-3 py-3.5 text-left text-[var(--ui-text)]">
      <Icon size={20} className="shrink-0 text-[var(--ui-secondary)]" />
      <span className="flex-1 min-w-0">
        <span className="block"><ClayText text={label} /></span>
        {hint && <span className="block text-xs text-[var(--ui-muted)] mt-0.5">{hint}</span>}
      </span>
      {children ?? <ChevronRight size={20} className="shrink-0 text-[var(--ui-muted)]" />}
    </Tag>
  );
}

function ProfileHeader({ children }) {
  const { logo, winter } = useTheme();
  const { profile, isPremium } = useProfile();
  const { openBilling } = useAppNav();
  const user = currentUser() || { first_name: 'Пользователь' };
  const balance = formatLeaves(profile.balance);

  const Header = winter ? WinterHeader : Fragment;

  return (
    <div className={winter ? 'profile-header' : 'ui-card profile-header'}>
      <Header>
        <h1 className="sr-only">Я</h1>
        <div className="profile-header__content">
          <Avatar
            src={user.avatar_kind === 'logo' ? logo : user.photo_url && user.id ? `/api/avatar/${user.id}` : null}
            className={`profile-header__avatar rounded-full object-cover shadow-lg${user.avatar_kind === 'logo' ? ' profile-header__avatar--logo' : ''}`}
            fallback={
              <div className="profile-header__avatar ui-avatar rounded-full flex items-center justify-center font-bold text-2xl shadow-inner" aria-hidden="true">
                {user.first_name?.[0] || <User size={28} />}
              </div>
            }
          />
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-[var(--ui-text)] truncate">{user.first_name || 'Профиль'}</h2>
            {user.username && <p className="text-sm text-[var(--ui-secondary)] truncate">@{user.username}</p>}
            {isPremium && <span className="profile-header__premium inline-flex items-center gap-1 rounded-lg px-1.5 text-xs font-bold"><Sparkles size={12} /> {profile.access_level === 'Premium' ? 'Premium' : 'Бесплатно'}</span>}
          </div>
          <button type="button" onClick={openBilling} className="profile-header__balance clay-raised-sm bg-rose-900 active:scale-95"
            aria-label={accessLabel(isPremium)} aria-description={balance}>
            <BalanceLeaf size={16} /> {balance}
          </button>
        </div>
        {children}
      </Header>
    </div>
  );
}

function DisplayName({ user }) {
  const [name, setName] = useState(user.first_name || '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault();
    if (pending || !name.trim()) return;
    setError('');
    setPending(true);
    try {
      const session = await withStandLock(() => api('/api/profile/name', { method:'PATCH', body:{name} }));
      if (currentUser()?.id !== session.user.id) return;
      setName(session.user.first_name);
      saveSession(session);
    } catch (e) {
      setError(e.message || 'Не удалось сохранить имя.');
    } finally { setPending(false); }
  }
  return <form className="ui-card" onSubmit={save}>
    <label className="block font-semibold">Имя для друзей
      <input className="ui-input mt-2" placeholder="Имя или псевдоним" maxLength={48} value={name}
        onChange={event => setName(event.target.value)} />
    </label>
    {error && <p role="alert">{error}</p>}
    {name.trim() && name !== user.first_name && <button className="ui-button ui-button--primary mt-3"
      disabled={pending} type="submit">{pending ? 'Сохраняю…' : 'Сохранить имя'}</button>}
  </form>;
}

function SettingsSection({ onOpen }) {
  const { appearance } = useTheme();
  const { profile, isPremium, refreshProfile } = useProfile();
  const { openBilling, openThemes, navigate } = useAppNav();
  const handleError = useErrorHandler();
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const reminderRequest = useRef(false);
  const tgUser = currentUser() || { first_name: 'Пользователь', username: '' };
  const lightThemeBonus = profile.bonuses?.find(b => b.kind === 'light_theme' && !b.done);

  const themeHint = lightThemeBonus && !isTestSite
    ? appearanceNames[appearance] + ' · за светлую тему +' + formatLeaves(lightThemeBonus.amount)
    : appearanceNames[appearance];

  const toggleReminders = async () => {
    if (reminderRequest.current) return;
    reminderRequest.current = true;
    setIsSavingReminder(true);
    try {
      await api('/api/settings', { method: 'PATCH', body: { diary_reminders: !profile.diary_reminders } });
      await refreshProfile();
    } catch (err) {
      handleError(err, 'Не удалось сохранить настройку');
    } finally { reminderRequest.current = false; setIsSavingReminder(false); }
  };

  // Выход только из этого браузера: сессия на сервере удаляется, приложение возвращается к экрану входа
  const logout = () => WebApp.showConfirm('Выйти из аккаунта на этом устройстве?', async (confirmed) => {
    if (!confirmed) return;
    try {
      await api('/api/auth/logout', { method: 'POST' });
      clearSession();
    } catch (error) {
      handleError(error, 'Не удалось завершить сеанс. Попробуй ещё раз.');
    }
  });

  return (
    <div className="flex flex-col gap-6">
      {import.meta.env.BASE_URL === '/test/' && <DisplayName user={tgUser} />}
      <div className="ui-card py-1! divide-y divide-[var(--ui-text)]/10">
        <MenuRow
          icon={isPremium ? Sparkles : BalanceLeaf}
          label={accessLabel(isPremium)}
          hint={subscriptionHint(profile)}
          onClick={openBilling}
        />
        <MenuRow icon={Leaf} label="Оформление" hint={themeHint} onClick={openThemes} />
        {!isTestSite && <MenuRow icon={MessageCircle} label="Как вести дневник" hint="Повторить подсказки"
          onClick={() => navigate({ tab: 'diary', showTour: true })} />}
        {!isTestSite && tgUser.auth_provider !== 'password' && <MenuRow icon={Bell} label="Напоминания о дневнике" hint="Вечером, если за день не было записей">
          <Switch checked={!!profile?.diary_reminders} label="Напоминания о дневнике" onClick={toggleReminders} disabled={!profile || isSavingReminder} />
        </MenuRow>}
        {!isTestSite && !isStandalone && (
          <MenuRow
            icon={Download}
            label="Приложение на телефон"
            hint="Дневник на главном экране, как обычное приложение"
            onClick={() => onOpen('install')}
          />
        )}
        {!isTestSite && <MenuRow icon={FileText} label="Публичная оферта" onClick={() => onOpen('offer')} />}
        <MenuRow icon={FileText} label="Контакты и реквизиты" onClick={() => onOpen('contacts')} />
        {profile?.is_partner && <MenuRow icon={Users} label="Партнёрская программа"
          hint={profile.partner_payouts_enabled ? "Приглашения, аналитика и вознаграждения" : "Статистика и создание ссылок"}
          onClick={() => onOpen('referral')} />}
        {profile?.is_admin && <MenuRow icon={Shield} label="Админ-панель" onClick={() => onOpen('admin')} />}
        {!isTestSite && !isTelegram && <MenuRow icon={ArrowRight} label="Выйти" onClick={logout}>{false}</MenuRow>}
      </div>

      <p className="ui-secondary text-center px-4">
        {isTestSite ? 'Доступ к дневнику хранится в этом браузере. Если удалить cookie, вернуться к записям не получится.' : <>
        «Азбука Я» работает и в браузере — на компьютере и телефоне:{' '}
        <a
          href={SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={isTelegram ? (event) => { event.preventDefault(); WebApp.openLink(SITE_URL); } : undefined}
          className="font-semibold text-[var(--ui-text)] underline underline-offset-4"
        >{SITE_HOST}</a>. {tgUser.auth_provider === 'password' ? 'Этот профиль не связан с Telegram.' : 'Вход через Telegram.'}
        </>}
      </p>
    </div>
  );
}

export default function ProfileTab({ request, active }) {
  const { preference, toggleTheme } = useTheme();
  const { profile } = useProfile();
  const { navigate, openBilling } = useAppNav();
  const [route, setRoute] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);

  const bonuses = profile.bonuses ?? [];
  const completed = bonuses.filter(b => b.done).length;
  const bonusStatus = !bonuses.length ? 'Пока нет заданий' : completed === bonuses.length ? 'Всё выполнено' : `${completed} из ${bonuses.length} заданий`;
  const giftBanner = import.meta.env.BASE_URL !== '/test/' && profile.payments_enabled && profile.prices?.premium_gifts?.length > 0
    ? <GiftBanner profile={profile} /> : null;

  // Вкладки остаются смонтированными. При уходе из «Я» закрываем её страницы и их обработчики «Назад».
  if (!active && route) setRoute(null);
  if (active && request && request.id !== handledRequest) {
    setHandledRequest(request.id);
    setRoute(request);
  }

  const page = route?.page;
  const section = route && !route.returnTo && page !== 'portrait' ? profileSection(route) : null;
  const openPage = page => setRoute({ page });
  const goHome = () => setRoute(null);
  const closePage = () => {
    setRoute(section ? { section } : null);
    if (route.returnTo) navigate({ tab: route.returnTo });
  };

  const goFromBonuses = (target) => {
    if (target.theme === 'light') {
      if (preference !== 'light') toggleTheme();
      return;
    }
    navigate(target);
  };

  const menu = (
    <div className="profile-menu" role="group" aria-label="Разделы вкладки «Я»">
      {import.meta.env.BASE_URL === '/test/' ? <FirstRun /> : <>
        {(profile.free_access || profile.access_level === 'Premium') && <ProfileTile title="Подписка" caption={subscriptionHint(profile)}
          art={{ image: premiumStar }} onClick={openBilling} />}
        {!giftBanner && <ProfileTile title="Подарить Premium" caption="История подарков"
          art="gift" onClick={() => openBilling('gifts')} />}
      </>}
      <ProfileTile title="Бонусы" caption={bonusStatus}
        art="bonuses" onClick={() => openPage('bonuses')} />
      <ProfileTile title="Психолог и группы" caption="Запись, чаты и помощь"
        art="friends" onClick={() => openPage('help')} />
      <ProfileTile title="Настройки" caption={isTestSite ? 'Имя, баланс и оформление' : 'Подписка и тема оформления'}
        art="settings" onClick={() => setRoute({ section: 'settings' })} />
    </div>
  );
  return (
    <div className="app-screen profile-screen ui-stack" lang="ru">
      <div className="profile-home" inert={!!section || page === 'help' || page === 'bonuses' || page === 'portrait'}>
        <ProfileHome active={active} resetId={route?.showIntro ? route.id : null} ProfileHeader={ProfileHeader} giftBanner={giftBanner} menu={menu}
          onSettings={() => setRoute({ section: 'settings' })} />
      </div>

      {section === 'settings' && (
        <Page title="Настройки" onBack={goHome}><SettingsSection onOpen={openPage} /></Page>
      )}

      {page === 'bonuses' && (
        <Page title="Бонусы" onBack={closePage}>
          <BonusesSection bonuses={profile.bonuses} categories={profile.categories} onGo={goFromBonuses} />
        </Page>
      )}
      {page === 'portrait' && <PortraitPage onBack={closePage} />}
      {page === 'help' && <Meetings key={route.id ?? 'profile'} onBack={closePage} />}
      {OfferPage && page === 'offer' && <OfferPage onBack={closePage} />}
      {page === 'contacts' && <Page title="Контакты и реквизиты" onBack={closePage}><div className="ui-card"><ContactInformation /></div></Page>}
      {page === 'install' && !isTestSite && <InstallPage onBack={closePage} />}
      {page === 'referral' && profile?.is_partner && <ReferralPage onBack={closePage} />}
      {page === 'admin' && profile?.is_admin && (
        <Page title="Админ-панель" onBack={closePage}>
          <AdminPanel section={route.section} />
        </Page>
      )}
    </div>
  );
}
