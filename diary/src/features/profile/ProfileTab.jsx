import ClayText from '../../components/ClayText';
import { Fragment, useId, useRef, useState } from 'react';
import { WinterHeader } from '../winter/WinterDecor';
import { User, Sparkles, BalanceLeaf, Bell, FileText, Shield, ChevronRight, Users, Leaf, Download, ArrowRight } from '../../components/ClayIcon';
import Avatar from '../../components/Avatar';
import Switch from '../../components/Switch';
import Page from '../../components/Page';
import { lazyScreen } from '../../components/lazyScreen';
import InstallPage from '../install/InstallPage';
import BonusesSection from '../bonuses/BonusesSection';
import { ContactInformation } from '../legal/ServiceInformation';
import ProfileArt from './ProfileArt';
import ReportsSection from '../reports/ReportsSection';
import { useGuide } from '../guide/context';
import { GuideStep } from '../guide/Guide';
import { isDemo } from '../guide/mode';
import CompatibilitySection from '../reports/compat/CompatibilitySection';
import { profileSection } from '../../navigation/routes';
import { useProfile, portraitState } from '../../context/profile';
import { useAppNav, useErrorHandler } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { formatLeaves } from '../diary/utils';
import { clearSession, currentUser, isStandalone, isTelegram } from '../../utils/platform';
import { useTheme } from '../../context/theme';
import './profile-header.css';

const WebApp = window.Telegram.WebApp;
const ReferralPage = lazyScreen(() => import('../referrals/ReferralCabinet'));
const AdminPanel = lazyScreen(() => import('../admin/AdminPanel'));
const OfferPage = lazyScreen(() => import('../legal/OfferPage'));
const PortraitPage = lazyScreen(() => import('./PortraitPage'));
// Тот же дневник в браузере: адрес сайта, с которого открыт мини-апп
const SITE_URL = window.location.origin;
const SITE_HOST = window.location.host;

const PORTRAIT_CAPTIONS = {
  tests: (p) => `${p.passed_tests} из ${p.total_tests} тестов`,
  ready: () => 'Можно создать',
  outdated: () => 'Можно обновить',
  done: () => 'Читать разбор',
};

function ProfileTile({ title, caption, art, onClick, completed, total }) {
  const captionId = useId();
  return (
    <button type="button" className="ui-card profile-tile" aria-label={title} aria-describedby={captionId} onClick={onClick}>
      <ProfileArt name={art} className="profile-tile__art" />
      <span className="flex-1 min-w-0">
        <ClayText className="profile-tile__title" text={title} />
        <span id={captionId} className="profile-tile__caption">{caption}</span>
        {total > 0 && completed != null && (
          <span className="profile-tile__progress" aria-hidden="true">
            <span style={{ width: `${Math.min(completed, total) / total * 100}%` }} />
          </span>
        )}
      </span>
      <ChevronRight className="profile-tile__arrow" size={16} />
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

function ProfileHeader({ onBonuses }) {
  const { logo, winter } = useTheme();
  const { profile, isPremium } = useProfile();
  const { openBilling } = useAppNav();
  const user = currentUser() || { first_name: 'Пользователь' };
  const bonuses = profile.bonuses ?? [];
  const completed = bonuses.filter(b => b.done).length;
  const bonusStatus = !bonuses.length ? 'Пока нет заданий' : completed === bonuses.length ? 'Всё выполнено' : `${completed} из ${bonuses.length} заданий`;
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
            <h2 className="text-lg font-bold text-[var(--ui-text)] truncate">{user.first_name}</h2>
            {user.username && <p className="text-sm text-[var(--ui-secondary)] truncate">@{user.username}</p>}
            {isPremium && <span className="profile-header__premium inline-flex items-center gap-1 rounded-lg px-1.5 text-xs font-bold"><Sparkles size={12} /> Premium</span>}
          </div>
          <button type="button" onClick={openBilling} className="profile-header__balance clay-raised-sm bg-rose-900 active:scale-95"
            aria-label={isPremium ? 'Подписка' : 'Подписка и баланс'} aria-description={balance}>
            <BalanceLeaf size={16} /> {balance}
          </button>
        </div>
      </Header>
      <button
        type="button"
        className={winter ? 'ui-card profile-header__bonuses' : 'profile-header__bonuses'}
        onClick={onBonuses}
        aria-label="Бонусы"
        aria-description={bonusStatus}
      >
        <ProfileArt name="bonuses" className="profile-header__gift" />
        <ClayText text="Бонусы" />
        <span className="ui-secondary ml-auto tabular-nums">{bonusStatus}</span>
        <ChevronRight className="profile-tile__arrow" size={16} />
      </button>
    </div>
  );
}

function SettingsSection({ onOpen }) {
  const { preference, toggleTheme, winter } = useTheme();
  const { profile, isPremium, refreshProfile } = useProfile();
  const { openBilling } = useAppNav();
  const handleError = useErrorHandler();
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const reminderRequest = useRef(false);
  const tgUser = currentUser() || { first_name: 'Пользователь', username: '' };
  const lightThemeBonus = profile.bonuses?.find(b => b.kind === 'light_theme' && !b.done);

  const themeHint = [
    winter && 'Выбранная тема вернётся 15 января',
    lightThemeBonus && `За первое включение · +${formatLeaves(lightThemeBonus.amount)}`,
  ].filter(Boolean).join('. ');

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
      <div className="ui-card py-1! divide-y divide-[var(--ui-text)]/10">
        <MenuRow
          icon={isPremium ? Sparkles : BalanceLeaf}
          label={isPremium ? 'Подписка' : 'Подписка и баланс'}
          hint={isPremium ? 'Premium активен' : 'Баланс расходуется по мере использования'}
          onClick={openBilling}
        />
        <MenuRow icon={Leaf} label="Светлая тема" hint={themeHint}>
          <Switch checked={preference === 'light'} label="Светлая тема" onClick={toggleTheme} />
        </MenuRow>
        {tgUser.auth_provider !== 'password' && <MenuRow icon={Bell} label="Напоминания о дневнике" hint="Вечером, если за день не было записей">
          <Switch checked={!!profile?.diary_reminders} label="Напоминания о дневнике" onClick={toggleReminders} disabled={!profile || isSavingReminder} />
        </MenuRow>}
        {!isStandalone && (
          <MenuRow
            icon={Download}
            label="Приложение на телефон"
            hint="Дневник на главном экране, как обычное приложение"
            onClick={() => onOpen('install')}
          />
        )}
        <MenuRow icon={FileText} label="Публичная оферта" onClick={() => onOpen('offer')} />
        <MenuRow icon={FileText} label="Контакты и реквизиты" onClick={() => onOpen('contacts')} />
        {profile?.is_partner && <MenuRow icon={Users} label="Партнёрская программа"
          hint={profile.partner_payouts_enabled ? "Приглашения, аналитика и вознаграждения" : "Статистика и создание ссылок"}
          onClick={() => onOpen('referral')} />}
        {profile?.is_admin && <MenuRow icon={Shield} label="Админ-панель" onClick={() => onOpen('admin')} />}
        {isDemo ? <MenuRow icon={ArrowRight} label="Открыть свой профиль" onClick={() => window.location.assign('?guide=personal')} />
          : !isTelegram && <MenuRow icon={ArrowRight} label="Выйти" onClick={logout}>{false}</MenuRow>}
      </div>

      <p className="ui-secondary text-center px-4">
        «Азбука Я» работает и в браузере — на компьютере и телефоне:{' '}
        <a
          href={SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={isTelegram ? (event) => { event.preventDefault(); WebApp.openLink(SITE_URL); } : undefined}
          className="font-semibold text-[var(--ui-text)] underline underline-offset-4"
        >{SITE_HOST}</a>. {isDemo ? 'Учебные данные хранятся в этой вкладке до обновления страницы.' : tgUser.auth_provider === 'password' ? 'Этот профиль не связан с Telegram.' : 'Вход через Telegram.'}
      </p>
    </div>
  );
}

export default function ProfileTab({ request, active }) {
  const guide = useGuide();
  const { preference, toggleTheme } = useTheme();
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const [route, setRoute] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);

  // Вкладки остаются смонтированными. При уходе из «Я» закрываем её страницы и их обработчики «Назад».
  if (!active && route) setRoute(null);
  if (active && request && request.id !== handledRequest) {
    setHandledRequest(request.id);
    setRoute(request);
  }

  const page = route?.page;
  const section = route && !route.returnTo ? profileSection(route) : null;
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

  return (
    <div className="app-screen profile-screen ui-stack" lang="ru">
      {guide && !section && <GuideStep />}
      <div className={guide ? 'profile-home guide-locked' : 'profile-home'} inert={!!guide || !!section || page === 'bonuses' || page === 'portrait'}>
        <ProfileHeader onBonuses={() => openPage('bonuses')} />
        <div className="profile-menu" role="group" aria-label="Разделы вкладки «Я»">
          <ProfileTile title="Отчёты" caption="Портрет личности и анализ записей"
            art="reports" onClick={() => setRoute({ section: 'reports' })} />
          <ProfileTile title="Друзья" caption="Приглашения и совместимость"
            art="friends" onClick={() => setRoute({ section: 'compatibility' })} />
          <ProfileTile title="Настройки" caption="Подписка и тема оформления"
            art="settings" onClick={() => setRoute({ section: 'settings' })} />
        </div>
      </div>

      <ReportsSection request={route} active={section === 'reports'} onBack={goHome}>
        <ProfileTile
          title="Портрет личности"
          caption={isGeneratingPortrait ? 'Формируется…' : PORTRAIT_CAPTIONS[portraitState(profile)](profile)}
          completed={profile.passed_tests}
          total={profile.total_tests}
          art="portrait"
          onClick={() => openPage('portrait')}
        />
      </ReportsSection>
      {section === 'compatibility' && (
        <Page title="Друзья" onBack={goHome}><CompatibilitySection /></Page>
      )}
      {section === 'settings' && (
        <Page title="Настройки" onBack={goHome}><SettingsSection onOpen={openPage} /></Page>
      )}

      {page === 'bonuses' && (
        <Page title="Бонусы" onBack={closePage}>
          <BonusesSection bonuses={profile.bonuses} categories={profile.categories} onGo={goFromBonuses} />
        </Page>
      )}
      {page === 'portrait' && <PortraitPage onBack={closePage} />}
      {page === 'offer' && <OfferPage onBack={closePage} />}
      {page === 'contacts' && <Page title="Контакты и реквизиты" onBack={closePage}><div className="ui-card"><ContactInformation /></div></Page>}
      {page === 'install' && <InstallPage onBack={closePage} />}
      {page === 'referral' && profile?.is_partner && <ReferralPage onBack={closePage} />}
      {page === 'admin' && profile?.is_admin && (
        <Page title="Админ-панель" onBack={closePage}>
          <AdminPanel section={route.section} />
        </Page>
      )}
    </div>
  );
}
