import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Avatar from '../../../components/Avatar';
import ClayText from '../../../components/ClayText';
import { Check, ChevronDown, ChevronRight, Heart, Plus, UserPlus, Users } from '../../../components/ClayIcon';
import { lazyScreen } from '../../../components/lazyScreen';
import Modal from '../../../components/Modal';
import Page from '../../../components/Page';
import { useBackDepth } from '../../../navigation/backStack';
import { useProfile } from '../../../context/profile';
import { api } from '../../../utils/api';
import { currentUser } from '../../../utils/platform';
import DiaryMascot from '../../profile/DiaryMascot';
import preview from '../../../assets/pairs/memories.webp';
import book from '../../../assets/intro/diary-welcome.webp';
import { choiceFor, pairedPerson, roles } from './selection';
import { friendName } from './friends';
import PairCards from './PairCards';
import { HeartHandshake, UsersRound, Layers, ArrowRight } from 'lucide-react';
import './pair.css';

const FriendPage = lazyScreen(() => import('./FriendPage'));
const Friends = lazyScreen(() => import('./CompatibilitySection'));
const stand = import.meta.env.BASE_URL === '/test/';
const InviteModal = lazyScreen(() => import('./InviteModal'));
const SendInvite = stand ? lazyScreen(() => import('./PairInvite').then(m => ({ default: m.SendInvite }))) : null;
const ReceiveInvite = stand ? lazyScreen(() => import('./PairInvite').then(m => ({ default: m.ReceiveInvite }))) : null;
const Conversation = stand ? lazy(() => import('./Conversation')) : null;
const Inbox = stand ? lazy(() => import('./SharedTalk').then(m => ({ default: m.Inbox }))) : null;
const Offer = stand ? lazyScreen(() => import('./SharedTalk').then(m => ({ default: m.Offer }))) : null;
const SharedTalk = stand ? lazyScreen(() => import('./SharedTalk')) : null;

function Face({ person, name = friendName(person) }) {
  const src = person.photo_url && `/api/avatar/${person.id}`;
  const initial = Array.from(name.trim())[0];
  return <span className="pair-avatar">
    <Avatar src={src} fallback={<span>{initial?.toUpperCase()}</span>} />
  </span>;
}

function Person({ person, self, animate, onClick }) {
  const handle = person?.username;
  const name = person?.first_name || handle || (self ? 'Я' : roles[person?.role] || 'Друг');
  const subtitle = handle ? '@' + handle : self ? 'Мой профиль' : person?.first_name ? roles[person.role] || 'Друг' : 'Без имени';
  const label = self ? 'Мой портрет личности' : person ? 'Выбрать другого человека' : 'Выбрать друга или партнёра';
  return <button type="button" className="pair-person" data-empty={!person || undefined}
    aria-label={label} aria-description={person && handle ? name + ' @' + handle : undefined} onClick={onClick}>
    <span className="pair-scene">
      {person ? <>
        <DiaryMascot initial={self ? 'welcome' : 'joy'} active={animate} decorative />
        <Face person={person} name={name} />
      </> : <>
        <img src={book} alt="" className="pair-ghost" />
        <span className="pair-question" aria-hidden="true">?</span>
        <span className="pair-avatar"><Plus size={22} /></span>
      </>}
    </span>
    <span className="pair-name"><b>{person ? name + (self && person.first_name ? ' · ты' : '') : 'Выбрать'}</b>
      {person && !self && <ChevronDown size={14} />}
    </span>
    <span className="pair-handle">{person ? subtitle : 'друга или партнёра'}</span>
  </button>;
}

function RoleChoices({choose,active}) {
  return <div className="pair-roles" role="group" aria-label="Кто этот человек для тебя?">
    {Object.entries(roles).map(([id,title])=><button type="button" key={id}
      className="clay-raised-sm" aria-pressed={active===id} onClick={()=>choose(id)}>
      {id==='friend'?<UsersRound size={20}/>:<HeartHandshake size={20}/>} {title}
    </button>)}
  </div>;
}

export default function Pair({ active, selected, select, onPortrait, request, handled }) {
  const { profile } = useProfile();
  const depth=useBackDepth();
  const [data,setData]=useState(null);
  const [failed,setFailed]=useState(false);
  const [dialog,show]=useState(null);
  const [token,setToken]=useState(null);
  const [choice,plan]=useState({});
  const [notice,notify]=useState('');
  const [busy,setBusy]=useState(false);
  const current=useRef(null);
  const lock=useRef(false);
  const close=()=>{ if(!lock.current) {show(null);notify('');plan({});} };
  const load=useCallback(async()=>{
    const job=Promise.all([api(stand ? '/api/test-friends' : '/api/friends'),api('/api/pair-cards')]);
    current.current=job;
    try {
      const [people,{pairs}]=await job;
      if(current.current!==job) return;
      const friends=people.friends.map(f=>({...f,...pairs[f.friendship_id]}));
      setData({...people,friends});
      setFailed(false);
      return friends;
    } catch { if(current.current===job) setFailed(true); }
    finally { if(current.current===job) current.current=null; }
  },[]);
  const join=useCallback(async (id,card)=>{
    const people=await load();
    if(!people) return;
    const person=people.find(f=>f.id===id);
    setToken(null);
    if(person) {
      select(choiceFor(person));
      show(card ? 'talk' : null);
      plan(card ? { person, card } : {});
    }
  },[load,select]);
  useEffect(()=>{
    if (!stand) return;
    function checkInvite() {
      const code=new URLSearchParams(location.hash.slice(1)).get('invite');
      if(!code) return;
      window.history.replaceState(window.history.state,'',location.pathname+location.search);
      setToken(code);
    }
    checkInvite();
    window.addEventListener('hashchange',checkInvite);
    return ()=>window.removeEventListener('hashchange',checkInvite);
  },[]);
  useEffect(()=>{
    if (!active) return;
    const refresh=()=>{ if(!document.hidden && !lock.current && !current.current) load(); };
    const first=setTimeout(refresh,0);
    // У открытой темы свой быстрый опрос. Весь список нужен реже и при возврате из Telegram.
    const timer=setInterval(refresh,stand ? 15000 : 30000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return ()=>{
      current.current=null;
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('focus',refresh);
    };
  },[load,profile.portrait,active,request?.id]);
  useEffect(()=>{
    if(!active || !request || handled.current===request.id)return;
    if(!request.openFriends && !(request.pickPair && data))return;
    const task=setTimeout(()=>{
      handled.current=request.id;
      if(request.openFriends) return show('friends');
      const picked=data.friends.find(f=>f.id===request.pickPair);
      if(picked?.role)select(choiceFor(picked));
      else {
        plan({person:picked});
        show('role');
      }
    },0);
    return ()=>clearTimeout(task);
  },[request,data,select,active,handled]);

  const friends=data?.friends??[];
  const partner=pairedPerson(friends,selected);
  const role=partner?.role;
  const me=currentUser();
  const waiting=data?.incoming_requests.length || 0;
  const incoming=friends.filter(f=>f.waiting>0 && f.id!==partner?.id);


  function pick(person,format) {
    if(lock.current)return;
    if(!person || person.role===format){
      select(choiceFor(person));
      close();
      return;
    }
    if(person.role) {
      plan({person,format});
      show('change');
      return;
    }
    setRole(person,format);
  }
  async function setRole(person,format) {
    if(lock.current)return;
    lock.current=true;
    current.current=null;
    setBusy(true);
    notify('');
    try {
      const result=await api('/api/pair-cards/'+person.friendship_id+'/role',{
        method:'POST',body:{role:format,previous:person.role||null},
      });
      setData(old=>old && ({...old,friends:old.friends.map(f=>f.friendship_id===person.friendship_id?{...f,role:result.role}:f)}));
      select(choiceFor(person));
      show(null);
      plan({});
      load();
    } catch(e) {
      notify(e.status===409?'Формат изменился. Выбери человека ещё раз.':'Не удалось сохранить выбор. Попробуй ещё раз.');
      show('choose');
      plan({format});
      load();
    } finally {lock.current=false;setBusy(false);}
  }
  function chooseRole(format,person) {
    if(person) return pick(person,format);
    plan({format});
    show('choose');
  }
  function invite(format,card) {
    plan({format,card});
    show('invite');
  }
  function offer(card,person) {
    plan({card,person});
    show('offer');
  }
  function open(person,card) {
    select(choiceFor(person));
    plan({person,card});
    show('talk');
  }
  function fromList(user) {
    const friend=friends.find(f=>f.id===user?.id && f.friendship_id===user.friendship_id) || user;
    if(friend?.role) pick(friend,friend.role);
    else {plan({person:friend});show('role');}
  }
  const action=()=>{
    if(!partner || !role){plan({person:partner});show('role');}
    else show('report');
  };
  return <section className="pair" aria-labelledby="pair-title">
    <div className="pair-heading">
      <ClayText as="h1" id="pair-title" text="Совместимость" />
      <button type="button" aria-label={waiting?'Друзья, заявок — '+waiting:'Друзья'} onClick={()=>show('friends')}>
        <Users size={25} />{waiting>0 && <span>{waiting}</span>}
      </button>
    </div>
    <div className="pair-profiles">
      <Person self person={me} animate={active && !depth} onClick={onPortrait}/>
      <span className="pair-heart" aria-hidden="true">{role==='friend'?<Users size={36}/>:<Heart size={36}/>}</span>
      <Person key={partner?.id||'empty'} person={partner} animate={active && !depth} onClick={()=>show('role')}/>
    </div>
    {failed && <button className="ui-button ui-button--secondary" type="button" onClick={load}>Обновить список друзей</button>}
    {stand && friends.some(f=>f.talks?.length) && <Suspense fallback={null}>
      <Inbox friends={friends} partner={partner} onOpen={open}/>
    </Suspense>}
    {incoming.map(f=><button key={f.id} type="button" className="pair-call" onClick={()=>pick(f,f.role)}>
      <Layers size={18}/><span><b>{friendName(f)}</b> · Твой ход в карточках ({f.waiting})</span><ArrowRight size={16}/>
    </button>)}
    {partner && role ? <>
      <div className="pair-controls">
        <button type="button" onClick={()=>{plan({person:partner});show('role');}} aria-label={'Изменить формат. Сейчас '+roles[role]}>
          {role==='friend'?<UsersRound size={16}/>:<HeartHandshake size={17}/>}{roles[role]}<ChevronDown size={12}/>
        </button>
        <button type="button" onClick={()=>show('role')}>Сменить человека</button>
      </div>
      <p className="pair-hook">{role==='friend'?'На чём держится ваша дружба и чем вы дополняете друг друга?':'В чём вы понимаете друг друга без слов, а где по-разному проявляете любовь?'}</p>
      <button type="button" className="ui-button ui-button--primary pair-action" onClick={action}>Узнать совместимость</button>
      {stand && <Suspense fallback={null}><Conversation onPlay={card=>offer(card,partner)}/></Suspense>}
      {active && <PairCards key={partner.id+'-'+partner.friendship_id+'-'+role} person={partner} role={role} onChange={load}/>}
    </>:<>
      <p className="pair-hook">{partner?'Кто этот человек для тебя?':'С кем хочешь узнать совместимость?'}</p>
      <RoleChoices choose={format=>chooseRole(format,partner)}/>
      {stand ? <Suspense fallback={null}><Conversation onPlay={card=>offer(card,partner)}/></Suspense> :
      <button className="pair-preview" type="button" onClick={action}>
        <span className="pair-preview-art"><img alt="" src={preview}/></span>
        <span><b>Карточки для двоих</b><small>20 вопросов в каждой теме. Ответы открываются, когда ответили оба.</small></span><ChevronRight size={18}/>
      </button>}
    </>}
    {stand && dialog==='offer' && <Offer card={choice.card} person={choice.person} friends={friends}
      onInvite={invite} onJoin={join} onClose={close}/>}
    {stand && dialog==='talk' && <SharedTalk person={choice.person} card={choice.card}
      onClose={()=>{close();load();}}/>}
    {dialog==='role' && <Modal title={choice.person?friendName(choice.person):'Кого выберем?'} onClose={close}>
      <div className="pair-setup">
        <RoleChoices active={choice.person?.role} choose={format=>chooseRole(format,choice.person)}/>
        <p>У друзей — общие интересы и приключения. У партнёров — близость, доверие и планы вдвоём.</p>
        {choice.person?.report_type && <p>Готовый отчёт откроется в формате «{choice.person.report_type==='partner'?'Партнёр':'Друг'}».</p>}
        <small>Формат действует для обоих.</small>
      </div>
    </Modal>}
    {dialog==='choose' && <Modal title={choice.format==='partner'?'Выбери партнёра':'Выбери друга'} onClose={close}>
      <div className="pair-setup">
        {notice && <p role="alert">{notice}</p>}
        {friends.map(f=><button key={f.id} type="button" className="pair-row" disabled={busy} onClick={()=>pick(f,choice.format)}>
          <Face person={f}/><span><b>{friendName(f)}</b>
            <small>{f.username?'@'+f.username:'В друзьях'}{f.role && ' · '+roles[f.role]}{f.waiting>0 && ' · Твой ход'}</small></span>
          {f.id===partner?.id && f.role===role?<Check size={18}/>:<ChevronRight size={16}/>}
        </button>)}
        {!data && <p role="status">{failed ? 'Не удалось загрузить друзей.' : 'Загружаю список друзей…'}</p>}
        {failed && <button className="ui-button ui-button--secondary" type="button" onClick={load}>Обновить список друзей</button>}
        {data && !friends.length && <p>{stand ? 'Пригласи человека по личной ссылке. Когда он примет приглашение, вы сможете отвечать на карточки вдвоём.' :
          'Пригласи человека по личной ссылке в Telegram. Когда он появится в списке, выбери его здесь.'}</p>}
        {friends.length>0 && <small>Выбранный формат будет общим для вас двоих.</small>}
        <button className="ui-button ui-button--primary" disabled={busy || (!stand && !data?.invite_link)} type="button" onClick={()=>invite(choice.format)}>
          <UserPlus size={19}/>Пригласить по ссылке
        </button>
        {partner && <button type="button" className="ui-button ui-button--quiet" onClick={()=>pick(null)}>Убрать выбор</button>}
      </div>
    </Modal>}
    {dialog==='change' && <Modal title="Сменить формат?" onClose={close}>
      <div className="pair-setup">
        <p><b>{friendName(choice.person)}</b> · {roles[choice.person.role]} → {roles[choice.format]}</p>
        <p>Темы изменятся у вас обоих. Общие карточки сохранят прогресс. К остальным ответам можно вернуться, сменив формат обратно.</p>
        <button type="button" disabled={busy} className="ui-button ui-button--primary" onClick={()=>setRole(choice.person,choice.format)}>
          {busy?'Сохраняю…':'Выбрать «'+roles[choice.format]+'»'}
        </button>
        <button type="button" className="ui-button ui-button--quiet" onClick={close}>Отмена</button>
      </div>
    </Modal>}
    {dialog==='invite' && (stand
      ? <SendInvite role={choice.format} card={choice.card} onClose={close} onJoin={join}/>
      : <InviteModal link={data.invite_link} title={choice.format==='partner'?'Пригласить партнёра':'Пригласить друга'}
        description="Отправь личную ссылку. Когда вы появитесь друг у друга в друзьях, выбери человека в списке. Карточки доступны сразу, а для совместимости нужны оба портрета личности."
        onClose={()=>{show('choose');load();}}/>)}
    {dialog==='friends' && <Page title="Друзья" onBack={()=>{close();load();}}>
      <Friends onChoose={fromList} onRefresh={load} onJoin={join} onPlay={offer}/>
    </Page>}
    {stand && token && <ReceiveInvite key={token} token={token} onClose={()=>setToken(null)} onJoin={join} />}
    {dialog==='report' && partner && role &&
      <FriendPage key={partner.id+'-'+role} friend={partner} relation={role} myGender={data.my_gender}
        onPlay={card=>offer(card,partner)}
        myPortrait={data.current_user_has_portrait} onBack={close} onChanged={load}
        onPortrait={()=>{close();onPortrait();}}/>}
  </section>;
}
