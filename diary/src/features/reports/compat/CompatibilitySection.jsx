import ClayText from '../../../components/ClayText';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, User, UserMinus, UserPlus, X } from '../../../components/ClayIcon';
import Avatar from '../../../components/Avatar';
import ProfileArt from '../../profile/ProfileArt';
import Spinner from '../../../components/Spinner';
import ScreenState from '../../../components/ScreenState';
import { lazyScreen } from '../../../components/lazyScreen';
import { friendName, compatStatus } from './friends';
import { useAppNav, useErrorHandler } from '../../../navigation/appNav';
import { api } from '../../../utils/api';
import useRemoveFriend from './useRemoveFriend';

const InviteModal = lazyScreen(() => import('./InviteModal'));
const Conversation = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./Conversation')) : null;
const Community = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./Community')) : null;

const SectionLabel = ({ children }) => (
  <h3 className="ui-section-label"><ClayText text={children} /></h3>
);

function FriendAvatar({ user }) {
  return (
    <Avatar
      src={user.photo_url}
      className="w-11 h-11 rounded-full object-cover shrink-0"
      fallback={
        <span className="w-11 h-11 shrink-0 rounded-full bg-rose-800 flex items-center justify-center text-lg font-bold text-[var(--ui-text)]">
          {(user.first_name || user.username)?.[0]?.toUpperCase() || <User size={22} />}
        </span>
      }
    />
  );
}

// Строка списка: аватар, имя, подпись и действие справа
function FriendRow({ user, caption, onClick, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className="w-full min-w-0 flex items-center gap-3 px-4 py-3 text-left">
      <FriendAvatar user={user} />
      <span className="flex-1 min-w-0">
        <span className="block text-[var(--ui-text)] font-bold truncate">{friendName(user)}</span>
        {caption}
      </span>
      {children}
    </Tag>
  );
}

// Раздел «Совместимость с друзьями»: приглашение по личной ссылке, заявки, друзья и анализ совместимости
export default function CompatibilitySection({ onChoose, onRefresh }) {
  const { navigate } = useAppNav();
  const handleError = useErrorHandler();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const load = useCallback(
    () => api(Conversation ? '/api/test-friends' : '/api/friends').then(value => { setData(value); setLoadError(false); }).catch(() => setLoadError(true)),
    [],
  );

  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [load]);

  const refresh = () => { onRefresh?.(); return load(); };
  const removeFriend = useRemoveFriend(refresh);
  const act = (path) => api(path, { method: 'POST' }).then(refresh).catch(err => handleError(err));

  function choose(friend) {
    if (onChoose) return onChoose(friend);
    navigate({tab:'reports', pickPair:friend?.id ?? 'choose'});
  }
  const demo = Conversation && <Suspense fallback={<Spinner />}>
    <Conversation showExample />
    <Community />
  </Suspense>;
  if (loadError) return <div className="flex flex-col gap-6">{demo}<ScreenState error title="Не удалось загрузить друзей" onRetry={load} /></div>;
  if (!data) return <Spinner />;

  const myPortrait = data.current_user_has_portrait;
  const hasRequests = data.incoming_requests.length > 0 || data.outgoing_requests.length > 0;

  const hasContacts = hasRequests || data.friends.length > 0;
  const portraitHint = !myPortrait && (
    <button type="button" onClick={() => navigate({ tab: 'tests' })} className="w-full min-h-11 text-sm text-[var(--ui-secondary)] underline underline-offset-2">
      Для совместимости нужен твой портрет личности — к тестам
    </button>
  );
  // Обложка и приглашение — одна карточка, пока друзей и заявок нет
  const introduction = (
    <section className="ui-card flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold text-[var(--ui-text)] text-lg"><ClayText text="Совместимость" /></h2>
        <ProfileArt name="friends" className="w-20! shrink-0" />
      </div>
      <p className="ui-secondary">
        Сравним ваши портреты личности и покажем, в чём вы дополняете друг друга, где нужно терпение и что помогает мириться.
      </p>
      <button type="button" onClick={() => setIsInviteOpen(true)} className="ui-button ui-button--primary">
        <UserPlus size={20} /> Пригласить друга
      </button>
      {portraitHint}
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      {!hasContacts && !Conversation && introduction}
      {Conversation && <button type="button" className="ui-button ui-button--primary" onClick={()=>choose()}>Выбрать друга или партнёра</button>}

      {hasRequests && (
        <section className="flex flex-col gap-2">
          <SectionLabel>Заявки</SectionLabel>
          <div className="clay-raised bg-rose-900 rounded-3xl divide-y divide-[var(--ui-text)]/10 overflow-hidden">
            {data.incoming_requests.map(req => (
              <FriendRow key={req.request_id} user={req} caption={<span className="block text-xs text-[var(--ui-muted)]">Хочет дружить</span>}>
                <button onClick={() => act(`/api/friends/accept/${req.request_id}`)} aria-label="Принять" className="ui-icon-button ui-inverse-surface bg-[var(--ui-text)] text-rose-950!">
                  <Check size={18} className="clay-icon--dark" />
                </button>
                <button onClick={() => act(`/api/friends/reject/${req.request_id}`)} aria-label="Отклонить" className="ui-icon-button">
                  <X size={18} />
                </button>
              </FriendRow>
            ))}
            {data.outgoing_requests.map(req => (
              <FriendRow key={req.request_id} user={req} caption={<span className="block text-xs text-[var(--ui-muted)]">Ждет ответа</span>}>
                <button onClick={() => act(`/api/friends/reject/${req.request_id}`)} className="clay-raised-sm min-h-11 px-3 text-sm font-medium text-[var(--ui-secondary)] bg-rose-950 rounded-xl">
                  Отменить
                </button>
              </FriendRow>
            ))}
          </div>
        </section>
      )}

      {hasContacts && <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <SectionLabel>Мои друзья</SectionLabel>
          {!Conversation && <button type="button" onClick={() => setIsInviteOpen(true)} className="ui-button ui-button--outline w-auto! min-h-11! py-1.5! px-3! text-sm!">
            <UserPlus size={16} /> Пригласить
          </button>}
        </div>
        {data.friends.length === 0 ? (
          <p className="text-sm text-[var(--ui-secondary)] text-center py-6 px-4 leading-relaxed clay-pressed bg-rose-900/40 rounded-3xl">
            {Conversation ? 'Приглашение пока ждёт ответа.' : 'Пока никого. Отправь другу личную ссылку — он появится здесь, как только ее откроет.'}
          </p>
        ) : (
          <div className="clay-raised bg-rose-900 rounded-3xl divide-y divide-[var(--ui-text)]/10 overflow-hidden">
            {[...data.friends].sort((a, b) => Number(b.has_compatibility) - Number(a.has_compatibility)).map(friend => {
              const status = compatStatus(friend, myPortrait);
              return (
                <div key={friend.id} className="flex items-center pr-2">
                  <FriendRow user={friend} onClick={() => choose(friend)}
                    caption={<span className="block text-xs text-[var(--ui-secondary)]">
                      {Conversation ? 'Выбрать для совместимости и карточек' : status.text}
                    </span>}>
                    <ChevronRight size={18} className="shrink-0 text-[var(--ui-muted)]" />
                  </FriendRow>
                  {!Conversation && <button type="button" className="ui-icon-button shrink-0"
                    aria-label={'Удалить из друзей · ' + friendName(friend)} onClick={() => removeFriend(friend)}>
                    <UserMinus size={18}/>
                  </button>}
                </div>
              );
            })}
          </div>
        )}
        {!Conversation && portraitHint}
      </section>}
      {demo}

      {isInviteOpen && <InviteModal link={data.invite_link} onClose={() => {setIsInviteOpen(false); refresh();}} />}
    </div>
  );
}
