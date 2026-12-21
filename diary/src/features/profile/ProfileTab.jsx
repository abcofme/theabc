import { TabTitle } from '../winter/WinterDecor';
import ClayText from '../../components/ClayText';
import { useRef, useState } from 'react';
import { User, Sparkles, BalanceLeaf, Bell, FileText, Shield, ChevronRight, Users, Leaf, Download, ArrowRight } from '../../components/ClayIcon';
import Avatar from '../../components/Avatar';
import Switch from '../../components/Switch';
import Page from '../../components/Page';
import { lazyScreen } from '../../components/lazyScreen';
import InstallPage from '../install/InstallPage';
import BonusesSection from '../bonuses/BonusesSection';
import { ContactInformation } from '../legal/ServiceInformation';
import headerVine from '../../assets/profile/header-vine-thick.webp';
import bonusArt from '../../assets/bonuses/report_competence.webp';
import portraitArt from '../../assets/bonuses/portrait.webp';
import ReportsSection from '../reports/ReportsSection';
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

const PAGES = ['bonuses', 'portrait', 'offer', 'contacts', 'admin', 'install', 'referral'];

const SECTIONS = [
  ['reports', 'Отчёты'],
  ['compatibility', 'Друзья'],
  ['settings', 'Настройки'],
];

const PORTRAIT_CAPTIONS = {
  tests: (p) => `${p.passed_tests} из ${p.total_tests} тестов`,
  ready: () => 'Можно создать',
  outdated: () => 'Можно обновить',
  done: () => 'Читать разбор',
};

function ProfileTile({ title, caption, art, cover, onClick, completed, total }) {
  const { winter } = useTheme();
  return (
    <button type="button" className="ui-card profile-tile" onClick={onClick}>
      {winter
        ? <span className="profile-tile__art winter-figure" data-cover={cover} aria-hidden="true" />
        : <img className="profile-tile__art" src={art} alt="" draggable="false" />}
      <span className="flex-1 min-w-0">
        <ClayText className="profile-tile__title" text={title} />
        {caption && <span className="profile-tile__caption">{caption}</span>}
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

function SettingsSection({ onOpen }) {
  const { preference, toggleTheme, winter, logo } = useTheme();
  const { profile, isPremium, refreshProfile } = useProfile();
  const { openBilling } = useAppNav();
  const handleError = useErrorHandler();
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const reminderRequest = useRef(false);
  const tgUser = currentUser() || { first_name: 'Пользователь', username: '' };
  const bonuses = profile?.bonuses ?? [];
  const completed = bonuses.filter(b => b.done).length;
  const lightThemeBonus = bonuses.find(b => b.kind === 'light_theme' && !b.done);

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
    <>
      {/* ШАПКА: АВАТАР, ИМЯ И СТАТУС */}
      <div className="profile-header min-w-0">
        <img className="profile-header__vine profile-header__vine--top" src={headerVine} alt="" aria-hidden="true" width="512" height="512" draggable="false" />
        <img className="profile-header__vine profile-header__vine--bottom" src={headerVine} alt="" aria-hidden="true" width="512" height="512" draggable="false" />
        <div className="profile-header__content flex flex-col items-center text-center w-full min-w-0">
          <Avatar
            src={tgUser.avatar_kind === 'logo' ? logo : tgUser.photo_url && tgUser.id ? `/api/avatar/${tgUser.id}` : null}
            className={`profile-header__avatar w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover shadow-lg shrink-0${tgUser.avatar_kind === 'logo' ? ' profile-header__avatar--logo' : ''}`}
            fallback={
              <div className="profile-header__avatar w-20 h-20 sm:w-24 sm:h-24 ui-avatar text-[var(--ui-text)] rounded-full flex items-center justify-center font-bold text-3xl shadow-inner shrink-0">
                {tgUser.first_name?.[0] || <User size={36} />}
              </div>
            }
          />
          <div className="w-full min-w-0 mt-3">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--ui-text)] truncate">{tgUser.first_name}</h2>
            {tgUser.username && <p className="text-sm sm:text-base text-[var(--ui-secondary)] font-medium truncate">@{tgUser.username}</p>}
          </div>
          <button type="button" onClick={openBilling} className="flex items-center gap-1 min-h-11 mt-2 active:scale-95" aria-label={isPremium ? 'Подписка' : 'Подписка и баланс'}>
            <span className={`font-bold px-3 py-1.5 rounded-xl text-sm sm:text-base flex items-center gap-1.5 clay-raised-sm ${
              isPremium ? 'profile-header__premium' : 'profile-header__balance bg-rose-900 border border-[var(--ui-border)] text-[var(--ui-text)]'
            }`}>
              {!profile ? '…' : isPremium ? <><Sparkles size={16} /> Premium</> : <><BalanceLeaf size={16} /> {formatLeaves(profile.balance)}</>}
            </span>
            <ChevronRight size={20} className="text-[var(--ui-muted)] shrink-0" />
          </button>
        </div>
      </div>

      <ProfileTile
        title="Бонусы"
        caption={!bonuses.length ? 'Пока нет заданий' : completed === bonuses.length ? 'Всё выполнено' : `${completed} из ${bonuses.length} заданий`}
        completed={completed}
        total={bonuses.length}
        art={bonusArt}
        cover="bonuses"
        onClick={() => onOpen('bonuses')}
      />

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
          {!isTelegram && <MenuRow icon={ArrowRight} label="Выйти" onClick={logout}>{false}</MenuRow>}
        </div>

        <p className="ui-secondary text-center px-4">
          «Азбука Я» работает и в браузере — на компьютере и телефоне:{' '}
          <a
            href={SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={isTelegram ? (event) => { event.preventDefault(); WebApp.openLink(SITE_URL); } : undefined}
            className="font-semibold text-[var(--ui-text)] underline underline-offset-4"
          >{SITE_HOST}</a>. {tgUser.auth_provider === 'password' ? 'Этот профиль не связан с Telegram.' : 'Вход через Telegram.'}
        </p>
      </div>
    </>
  );
}

export default function ProfileTab({ request, active }) {
  const { preference, toggleTheme } = useTheme();
  const { profile, isGeneratingPortrait } = useProfile();
  const { navigate } = useAppNav();
  const [section, setSection] = useState('reports');
  const [page, setPage] = useState(null);
  const [pageOrigin, setPageOrigin] = useState(null);
  const [handledRequest, setHandledRequest] = useState(null);

  if (request && request.id !== handledRequest) {
    setHandledRequest(request.id);
    setSection(profileSection(request));
    setPage(PAGES.includes(request.page) ? request.page : null);
    setPageOrigin(request.returnTo || null);
  }

  const closePage = () => {
    setPage(null);
    setPageOrigin(null);
    if (pageOrigin) navigate({ tab: pageOrigin });
  };

  const goFromBonuses = (target) => {
    if (target.theme === 'light') {
      if (preference !== 'light') toggleTheme();
      return;
    }
    setPage(null);
    setPageOrigin(null);
    navigate(target);
  };

  const showReports = section === 'reports';
  return (
    <div className="app-screen ui-stack" lang="ru">
      <TabTitle title="Я" />
      <div className="ui-segmented" role="group" aria-label="Разделы вкладки «Я»">
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>

      {showReports && <ProfileTile
        title="Портрет личности"
        caption={isGeneratingPortrait ? 'Формируется…' : PORTRAIT_CAPTIONS[portraitState(profile)](profile)}
        completed={profile.passed_tests}
        total={profile.total_tests}
        art={portraitArt}
        cover="portrait-woman"
        onClick={() => setPage('portrait')}
      />}
      <ReportsSection request={request} visible={showReports} active={active && showReports} />
      {section === 'compatibility' && <CompatibilitySection />}
      {section === 'settings' && <SettingsSection onOpen={setPage} />}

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
          <AdminPanel section={request?.page === 'admin' ? request.section : null} />
        </Page>
      )}
    </div>
  );
}
