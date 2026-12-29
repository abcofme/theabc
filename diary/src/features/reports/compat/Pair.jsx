import { useCallback, useEffect, useRef, useState } from 'react';
import Avatar from '../../../components/Avatar';
import ClayText from '../../../components/ClayText';
import { Check, ChevronDown, Heart, Plus, UserPlus, Users } from '../../../components/ClayIcon';
import { lazyScreen } from '../../../components/lazyScreen';
import Modal from '../../../components/Modal';
import Page from '../../../components/Page';
import { useBackDepth } from '../../../navigation/backStack';
import { useProfile } from '../../../context/profile';
import { api } from '../../../utils/api';
import { currentUser } from '../../../utils/platform';
import DiaryMascot from '../../profile/DiaryMascot';
import anya from '../../../assets/intro/anya-avatar.webp';
import book from '../../../assets/intro/diary-welcome.webp';
import { EXAMPLE, selectedFriend } from './selection';
import './pair.css';

const FriendPage = lazyScreen(() => import('./FriendPage'));
const Friends = lazyScreen(() => import('./CompatibilitySection'));
const SendInvite = lazyScreen(() => import('./PairInvite').then(m => ({ default: m.SendInvite })));
const ReceiveInvite = lazyScreen(() => import('./PairInvite').then(m => ({ default: m.ReceiveInvite })));

function Face({ person }) {
  const src = person.example ? anya : person.photo_url && `/api/avatar/${person.id}`;
  const initial = (person.first_name || person.username || person.alias || 'Я').trim()[0];
  return <span className="pair-avatar">
    <Avatar src={src} fallback={<span>{initial?.toUpperCase()}</span>} />
  </span>;
}

function Person({ person, self, animate, onClick }) {
  const handle = person?.username || person?.alias;
  const name = person?.first_name || (self ? 'Я' : 'Друг');
  const subtitle = handle ? '@' + handle : self ? 'Мой профиль' : 'Друг';
  const label = self ? 'Мой портрет личности' : person ? 'Выбрать другого человека' : 'Пригласить друга или партнёра';
  return <button type="button" className="pair-person" data-empty={!person || undefined}
    aria-label={label} aria-description={person && handle ? name + ' @' + handle : undefined} onClick={onClick}>
    <span className="pair-scene">
      {person ? <>
        <DiaryMascot initial={self ? 'welcome' : 'joy'} active={animate} decorative />
        <Face person={person} />
      </> : <>
        <img src={book} alt="" className="pair-ghost" />
        <span className="pair-question" aria-hidden="true">?</span>
        <span className="pair-avatar"><Plus size={22} /></span>
      </>}
    </span>
    <span className="pair-name"><b>{person ? name + (self && person.first_name ? ' · ты' : '') : 'Пригласить'}</b>
      {person && !self && <ChevronDown size={14} />}
    </span>
    <span className="pair-handle">{person ? subtitle : 'друга или партнёра'}{person?.example && ' · пример'}</span>
  </button>;
}

function Example({ onClose, invite }) {
  return <Page title="Совместимость с Аней" onBack={onClose}>
    <div className="ui-stack">
      <p className="ui-secondary">Пример на вымышленных данных. Твои записи и тесты здесь не используются.</p>
      <section className="ui-card ui-stack">
        <ClayText as="h3" className="text-xl" text="Забота на двух языках" />
        <p>Аня рассказывает, как поссорилась с подругой. У тебя сразу есть идея, что ей написать. А Аня замолкает.</p>
        <p>Для тебя предложить решение — способ быть рядом. Ане сначала важно услышать, что ты понимаешь, как ей обидно.</p>
        <strong>Что поможет вам сблизиться?</strong>
        <p>Попробуй спросить «Хочешь, я просто послушаю или вместе придумаем ответ?»</p>
      </section>
      <button className="ui-button ui-button--primary" onClick={invite}>Пригласить друга</button>
    </div>
  </Page>;
}

export default function Pair({ selected, select, onPortrait }) {
  const { profile } = useProfile();
  const depth = useBackDepth();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [dialog, show] = useState(null);
  const [token, setToken] = useState(null);
  const current = useRef(null);
  const invited = useRef(null);
  const [friendPage, setFriendPage] = useState(null);
  const close = () => { invited.current = null; show(null); };
  const load = useCallback(() => {
    const request = api('/api/test-friends');
    current.current = request;
    return request.then(people => {
      if (current.current !== request) return;
      setData(people);
      setFailed(false);
      if (invited.current) {
        const joined = people.friends.find(f => !invited.current.has(f.id));
        if (joined) {
          select(joined.id);
          invited.current = null;
          show(null);
        }
      }
    }).catch(() => { if (current.current === request) setFailed(true); });
  }, [select]);

  useEffect(() => {
    function checkInvite() {
      const code = new URLSearchParams(location.hash.slice(1)).get('invite');
      if (!code) return;
      window.history.replaceState(window.history.state, '', location.pathname + location.search);
      setToken(code);
    }
    checkInvite();
    window.addEventListener('hashchange', checkInvite);
    return () => window.removeEventListener('hashchange', checkInvite);
  }, []);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) load(); };
    load();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      current.current = null;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [load, profile.portrait]);

  useEffect(() => {
    if (dialog !== 'invite') return;
    const timer = setInterval(() => { if (!document.hidden) load(); }, 6000);
    return () => clearInterval(timer);
  }, [load, dialog]);

  const friends = data?.friends ?? [];
  const partner = selectedFriend(friends, selected);
  const me = { ...currentUser(), alias: data?.my_alias };
  const waiting = data?.incoming_requests.length || 0;
  const choose = id => { select(id); close(); };
  const invite = () => {
    invited.current = new Set(friends.map(f => f.id));
    show('invite');
  };
  const change = () => partner ? show('choose') : invite();
  const compare = () => {
    if (failed || !data) return load();
    if (!partner) return invite();
    if (partner.example) return show('example');
    setFriendPage(partner);
  };
  const join = id => { setToken(null); choose(id); load(); };

  return <section className="pair" aria-labelledby="pair-title">
    <div className="pair-heading">
      <ClayText as="h1" id="pair-title" text="Совместимость" />
      <button type="button" aria-label={waiting ? `Друзья, заявок — ${waiting}` : 'Друзья'} onClick={() => show('friends')}>
        <Users size={25} />{waiting > 0 && <span>{waiting}</span>}
      </button>
    </div>
    <div className="pair-profiles">
      <Person self person={me} animate={!depth} onClick={onPortrait} />
      <span className="pair-heart" aria-hidden="true"><Heart size={36} /></span>
      <Person key={partner?.id || 'empty'} person={partner} animate={!depth} onClick={change} />
    </div>
    <p className="pair-hook">{failed ? 'Не получилось загрузить друзей. Проверь подключение.'
      : 'В чём вы понимаете друг друга без слов, а в чём совсем не похожи?'}</p>
    <button className="ui-button ui-button--primary pair-action" disabled={!data && !failed} onClick={compare}>
      {failed ? 'Обновить список друзей' : 'Узнать совместимость'}
    </button>
    {dialog === 'invite' && <SendInvite onClose={close} onExample={() => choose(EXAMPLE.id)} />}
    {dialog === 'friends' && <Page title="Друзья" onBack={() => { close(); load(); }}><Friends /></Page>}
    {dialog === 'choose' && <Modal title="С кем сравнить?" onClose={close}>
      {friends.map(friend => <button key={friend.id} type="button" className="ui-row pair-row" onClick={() => choose(friend.id)}>
        <Face person={friend} /><span><b>{friend.first_name || 'Друг'}</b>
          <small>@{friend.username || friend.alias}</small></span>
        {friend.id === partner?.id && <Check size={18} />}
      </button>)}
      <button type="button" className="ui-button ui-button--primary mt-3" onClick={invite}>
        <UserPlus size={20} /> Пригласить
      </button>
      <button type="button" className="ui-button ui-button--quiet mt-2"
        onClick={() => choose(partner?.example ? null : EXAMPLE.id)}>
        {partner?.example ? 'Убрать пример' : 'Попробовать с Аней · пример'}
      </button>
    </Modal>}
    {dialog === 'example' && <Example onClose={close} invite={invite} />}
    {token && <ReceiveInvite token={token} onClose={() => setToken(null)} onJoin={join} />}
    {friendPage && <FriendPage friend={friendPage} myGender={data.my_gender} myPortrait={data.current_user_has_portrait}
      onBack={() => setFriendPage(null)} onChanged={load}
      onPortrait={() => { setFriendPage(null); onPortrait(); }} />}
  </section>;
}
