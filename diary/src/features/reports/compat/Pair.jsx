import { useCallback, useEffect, useRef, useState } from 'react';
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
import anya from '../../../assets/intro/anya-avatar.webp';
import book from '../../../assets/intro/diary-welcome.webp';
import { EXAMPLE, choiceFor, pairedPerson, roles } from './selection';
import { friendName } from './friends';
import PairCards from './PairCards';
import { HeartHandshake, UsersRound, Layers, ArrowRight } from 'lucide-react';
import './pair.css';

const FriendPage = lazyScreen(() => import('./FriendPage'));
const Friends = lazyScreen(() => import('./CompatibilitySection'));
const stand = import.meta.env.BASE_URL === '/test/';
const ExampleCards = stand ? lazyScreen(() => import('./Conversation')) : null;
const InviteModal = lazyScreen(() => import('./InviteModal'));
const SendInvite = stand ? lazyScreen(() => import('./PairInvite').then(m => ({ default: m.SendInvite }))) : null;
const ReceiveInvite = stand ? lazyScreen(() => import('./PairInvite').then(m => ({ default: m.ReceiveInvite }))) : null;

function Face({ person }) {
  const src = stand && person.example ? anya : person.photo_url && `/api/avatar/${person.id}`;
  const initial = (person.first_name || person.username || person.alias || 'Я').trim()[0];
  return <span className="pair-avatar">
    <Avatar src={src} fallback={<span>{initial?.toUpperCase()}</span>} />
  </span>;
}

function Person({ person, self, animate, onClick }) {
  const handle = person?.username || person?.alias;
  const name = person?.first_name || handle || (self ? 'Я' : 'Друг');
  const subtitle = handle ? '@' + handle : self ? 'Мой профиль' : 'Друг';
  const label = self ? 'Мой портрет личности' : person ? 'Выбрать другого человека' : 'Выбрать друга или партнёра';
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
    <span className="pair-name"><b>{person ? name + (self && person.first_name ? ' · ты' : '') : 'Выбрать'}</b>
      {person && !self && <ChevronDown size={14} />}
    </span>
    <span className="pair-handle">{person ? subtitle : 'друга или партнёра'}{stand && person?.example && ' · пример'}</span>
  </button>;
}

function Example({ onClose, invite, role }) {
  const scene = [
    'Аня рассказывает, как поссорилась с подругой. У тебя сразу есть идея, что ей написать. А Аня замолкает.',
    'Для тебя предложить решение — способ быть рядом. Ане сначала важно услышать, что ты понимаешь, как ей обидно.',
    'Попробуй спросить «Хочешь, я просто послушаю или вместе придумаем ответ?»',
  ];
  return <Page title="Совместимость с Аней" onBack={onClose}>
    <div className="ui-stack">
      <p className="ui-secondary">Пример на вымышленных данных. Твои записи и тесты здесь не используются.</p>
      <section className="ui-card ui-stack">
        <ClayText as="h3" className="text-xl" text={role==='partner'?'Забота на двух языках':'Как поддержать друга'} />
        <p>{scene[0]}</p>
        <p>{scene[1]}</p>
        <strong>Что поможет вам сблизиться?</strong>
        <p>{scene[2]}</p>
      </section>
      {ExampleCards && <ExampleCards content={scene.join(' ')} demo />}
      <button className="ui-button ui-button--primary" onClick={invite}>{role==='friend'?'Пригласить друга':'Пригласить партнёра'}</button>
    </div>
  </Page>;
}


function RoleChoices({choose,active}) {
  return <div className="pair-roles" role="group" aria-label="Кто этот человек для тебя?">
    {Object.entries(roles).map(([id,title])=><button type="button" key={id}
      className="clay-raised-sm" aria-pressed={active===id} onClick={()=>choose(id)}>
      {id==='friend'?<UsersRound size={20}/>:<HeartHandshake size={20}/>} {title}
    </button>)}
  </div>;
}

export default function Pair({ active, selected, select, onPortrait, request, handled, example, saveExample }) {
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
  const join=useCallback(async id=>{
    const people=await load();
    if(!people) return;
    const person=people.find(f=>f.id===id);
    setToken(null);
    if(person) {
      select(choiceFor(person));
      show(null);
      plan({});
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
  const partner=pairedPerson(friends,selected,stand ? EXAMPLE : null);
  const role=partner?.example?selected.demoRole:partner?.role;
  const me={...currentUser(),alias:data?.my_alias};
  const waiting=data?.incoming_requests.length || 0;
  const incoming=friends.filter(f=>f.waiting>0 && f.id!==partner?.id);


  function pick(person,format) {
    if(lock.current)return;
    if(!person || person.example || person.role===format){
      select(choiceFor(person,format));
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
  function invite(format) {
    plan({format});
    show('invite');
  }
  function fromList(user) {
    const friend=friends.find(f=>f.id===user?.id && f.friendship_id===user.friendship_id) || user;
    if(friend?.role) pick(friend,friend.role);
    else {plan({person:friend});show('role');}
  }
  const action=()=>{
    if(!partner || !role){plan({person:partner});show('role');}
    else show(partner.example?'example':'report');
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
      {active && <PairCards key={partner.id+'-'+partner.friendship_id+'-'+role} person={partner} role={role}
        example={example} saveExample={saveExample} onChange={load}/>}
    </>:<>
      <p className="pair-hook">{partner?'Кто этот человек для тебя?':'С кем хочешь узнать совместимость?'}</p>
      <RoleChoices choose={format=>chooseRole(format,partner)}/>
      <button className="pair-preview" type="button" onClick={action}>
        <span className="pair-preview-art"><img alt="" src={preview}/></span>
        <span><b>Карточки для двоих</b><small>20 вопросов в каждой теме. Ответы открываются, когда ответили оба.</small></span><ChevronRight size={18}/>
      </button>
    </>}
    {stand && <button className="pair-preview" type="button" onClick={()=>show('friends')}>
      <span className="pair-preview-art"><img alt="" src={book}/></span>
      <span><b>Друзья и сообщество</b><small>Вопросы для разговора, чат и помощь</small></span><ChevronRight size={18}/>
    </button>}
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
            <small>{f.username||f.alias?'@'+(f.username||f.alias):'В друзьях'}{f.role && ' · '+roles[f.role]}{f.waiting>0 && ' · Твой ход'}</small></span>
          {f.id===partner?.id && f.role===role?<Check size={18}/>:<ChevronRight size={16}/>}
        </button>)}
        {!data && <p role="status">{failed ? 'Не удалось загрузить друзей.' : 'Загружаю список друзей…'}</p>}
        {failed && <button className="ui-button ui-button--secondary" type="button" onClick={load}>Обновить список друзей</button>}
        {data && !friends.length && <p>{stand ? 'Пригласи человека по личной ссылке или попробуй карточки с Аней.' :
          'Пригласи человека по личной ссылке в Telegram. Когда он появится в списке, выбери его здесь.'}</p>}
        {friends.length>0 && <small>Выбранный формат будет общим для вас двоих.</small>}
        <button className="ui-button ui-button--primary" disabled={busy || (!stand && !data?.invite_link)} type="button" onClick={()=>invite(choice.format)}>
          <UserPlus size={19}/>Пригласить по ссылке
        </button>
        {stand && <button type="button" className="pair-row" disabled={busy} onClick={()=>pick(EXAMPLE,choice.format)}>
          <Face person={EXAMPLE}/><span><b>Попробовать с Аней</b><small>Пример · {roles[choice.format]}</small></span><ChevronRight size={16}/>
        </button>}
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
      ? <SendInvite role={choice.format} onClose={close} onJoin={join} onExample={()=>pick(EXAMPLE,choice.format)}/>
      : <InviteModal link={data.invite_link} title={choice.format==='partner'?'Пригласить партнёра':'Пригласить друга'}
        description="Отправь личную ссылку. Когда вы появитесь друг у друга в друзьях, выбери человека в списке. Карточки доступны сразу, а для совместимости нужны оба портрета личности."
        onClose={()=>{show('choose');load();}}/>)}
    {dialog==='friends' && <Page title="Друзья" onBack={()=>{close();load();}}>
      <Friends onChoose={fromList} onRefresh={load}/>
    </Page>}
    {stand && dialog==='example' && <Example role={role} onClose={close} invite={()=>invite(role)} />}
    {stand && token && <ReceiveInvite token={token} onClose={()=>setToken(null)} onJoin={join} />}
    {dialog==='report' && partner && role && !partner.example &&
      <FriendPage key={partner.id+'-'+role} friend={partner} relation={role} myGender={data.my_gender}
        myPortrait={data.current_user_has_portrait} onBack={close} onChanged={load}
        onPortrait={()=>{close();onPortrait();}}/>}
  </section>;
}
