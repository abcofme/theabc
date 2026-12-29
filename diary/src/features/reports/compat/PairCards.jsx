import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronRight, RefreshCw, Send } from '../../../components/ClayIcon';
import { GalleryHorizontalEnd, HeartHandshake, LockKeyhole, UsersRound } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import Modal from '../../../components/Modal';
import Page from '../../../components/Page';
import Spinner from '../../../components/Spinner';
import { api } from '../../../utils/api';
import { friendName } from './friends';
import { roles } from './selection';
import { cardDecks } from './cardDecks';
import { anyaCards } from './anyaCards';
import { deckPath, decksFor, exampleAnswers, startIndex, tally } from './cardProgress';
import './cards.css';

const covers=import.meta.glob('../../../assets/pairs/*.webp',{eager:true,query:'?url',import:'default'});
const stand = import.meta.env.BASE_URL === '/test/';
const cover=id=>covers['../../../assets/pairs/'+(stand && id==='trust'?'friendship':id)+'.webp'];
const tones={memories:'peach',dreams:stand?'sky':'lilac',everyday:'mint',friendship:'honey',adventures:'sky',care:'pink',future:'mint',trust:stand?'honey':'lilac'};

// Ignore old reads, including a poll that started before the participant sent an answer.
function useCards(path,onChange,interval) {
  const [data,setData]=useState(null);
  const [error,setError]=useState(false);
  const pending=useRef(null);
  const accept=useCallback(value=>{
    pending.current=null;
    setError(false);
    setData(value);
  },[]);
  const refresh=useCallback(()=>{
    if(!path || document.hidden || pending.current) return;
    const request=api(path);
    pending.current=request;
    request.then(value=>{
      if(pending.current===request) accept(value);
    }).catch(err=>{
      if(pending.current!==request) return;
      pending.current=null;
      if ([403,404,409].includes(err.status)) {
        setData(null);
        onChange();
      }
      setError(true);
    });
  },[accept,path,onChange]);
  useEffect(()=>{
    if(!path) return;
    refresh();
    const timer=setInterval(refresh,interval);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      pending.current=null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[refresh,interval,path]);
  return {data,error,refresh,accept};
}

function Cover({deck,score,choose,example}) {
  const {opened,mine,other}=score || {};
  const waiting=other-opened;
  const status=opened===20?'Все ответы открыты':!example && waiting>0?'Твой ход · '+waiting:
    mine>opened?'Ждём ответ · '+opened+'/20':opened?'Вместе · '+opened+'/20':'20 вопросов';
  return <button className="duo-cover" type="button" onClick={()=>choose(deck)} data-tone={tones[deck.id]}>
    <img alt="" src={cover(deck.id)} width="82" height="82"/>
    <b>{deck.title}</b><span>{status}</span>
    {mine>0 && <i><i style={{width:opened*5+'%'}}/></i>}
  </button>;
}

function Locked({waiting}) {
  return <div className="duo-locked">
    <i aria-hidden="true"><i/><i/><i/></i>
    <strong><LockKeyhole size={15}/>{waiting?'Ответ откроется после твоего':'Твой ответ сохранён'}</strong>
  </div>;
}

function AnswerPage({person,role,deck,onChange,close,example,saveExample}) {
  const path=stand && person.example?null:deckPath(person.friendship_id,role,deck.id);
  const {data,error,refresh,accept}=useCards(path,onChange,4500);
  const answers=stand && person.example?exampleAnswers(anyaCards[deck.id],example):data?.answers;
  const [selected,select]=useState(null);
  const index=selected??(answers?startIndex(answers):0);
  // При фоновом обновлении новый ответ собеседника не должен менять вопрос под черновиком.
  if(answers && selected===null) select(index);
  const [drafts,setDrafts]=useState({});
  const [failure,fail]=useState('');
  const [busy,send]=useState(false);
  const [leaving,leave]=useState(false);
  const top=useRef(null);
  const lock=useRef(false);
  const name=friendName(person);
  const response=answers?.[index];
  const text=drafts[index] || '';
  const count=answers && tally(answers);
  const unlocked=response?.mine && response.other;
  const go=i=>{ if (!lock.current) { select(i); fail(''); } };
  const back=()=>{
    if (busy) return;
    if (Object.entries(drafts).some(([i,s])=>s.trim() && !answers?.[i]?.mine)) leave(true);
    else close();
  };
  useLayoutEffect(()=>{
    if(top.current)top.current.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[index]);
  async function submit(e) {
    e.preventDefault();
    if(lock.current || !text.trim() || response.mine) return;
    lock.current=true;
    select(index);
    send(true);
    fail('');
    try {
      if(stand && person.example) saveExample(deck.id,index,text.trim());
      else accept(await api(path,{method:'POST',body:{index,answer:text.trim()}}));
      setDrafts(old=>({...old,[index]:''}));
    } catch (err) {
      if([403,404,409].includes(err.status)) { refresh(); onChange(); }
      fail(err.status===409?err.message:'Не удалось сохранить ответ. Попробуй ещё раз.');
    } finally {lock.current=false; send(false);}
  }
  return <Page title={deck.title} onBack={back}>
    <div className="duo-play" ref={top}>
      <div className="duo-tag"><strong>Ты и {name}</strong><span>{roles[role]}{stand && person.example?' · пример':''}</span></div>
      {error && <button className="ui-button ui-button--secondary" type="button" onClick={refresh}>
        <RefreshCw size={17}/> Обновить ответы
      </button>}
      {!response && !error && <Spinner/>}
      {response && <>
        <div className="duo-status"><b>Вопрос {index+1} из 20</b><span>Открыто вдвоём · {count.opened}/20</span></div>
        <div className="duo-slots" aria-label="Перейти к вопросу">
          {answers.map((a,i)=>{
            const state=a.other?'Открыт':a.waiting?'Твой ход':a.mine?'Ждём второй ответ':'Новый';
            return <button key={i} type="button" disabled={busy} onClick={()=>go(i)}
              aria-label={'Вопрос '+(i+1)+'. '+state} aria-current={i===index?'step':undefined}
              data-mark={a.other?'both':a.waiting?'wait':a.mine?'mine':'empty'}>{i+1}</button>;
          })}
        </div>
        <article className="duo-question" data-tone={tones[deck.id]} key={index}>
          <img alt="" src={cover(deck.id)} width="75" height="75"/>
          <h3 aria-live="polite">{deck.questions[index]}</h3>
        </article>
        {stand && person.example && <small className="ui-secondary">Пример с Аней. Её ответы подготовлены заранее. Твои остаются в этой вкладке.</small>}
        {unlocked ? <section className="duo-answers" aria-live="polite">
          <div className="duo-status"><b><Check size={18}/> Оба ответа открыты</b></div>
          <div><small>Ты</small><p>{response.mine}</p></div>
          <div><small>{name}</small><p>{response.other}</p></div>
        </section> : <>
          {response.waiting && <div className="duo-peer"><b>{name} · ответ уже есть</b><Locked waiting/></div>}
          {response.mine ? <div className="duo-peer" role="status">
            <Locked/><p>Ждём второй ответ. Можно перейти к следующему вопросу.</p>
          </div>:<form className="duo-compose" onSubmit={submit}>
            <textarea rows={3} className="ui-input" aria-label="Твой ответ" maxLength={1000} placeholder="Твой ответ…"
              readOnly={busy} value={text} onChange={e=>{setDrafts({...drafts,[index]:e.target.value});fail('');}}/>
            <small className="ui-secondary">Ответы откроются, когда вы оба ответите. После отправки ответ изменить нельзя.</small>
            <button type="submit" className="ui-button ui-button--primary" disabled={!text.trim() || busy}>
              <Send size={18}/>{busy?'Сохраняю…':'Ответить'}
            </button>
          </form>}
        </>}
        {failure && <p role="alert">{failure}</p>}
        {count.opened===20 && <strong role="status">Готово! Все 20 карточек открыты для вас обоих.</strong>}
        {count.mine===20 && count.opened<20 && <p>Все твои ответы на месте. Вдвоём открыто {count.opened} из 20.</p>}
        <div className="duo-move">
          <button type="button" className="ui-button ui-button--secondary" disabled={busy || index===0}
            aria-label="Предыдущий вопрос" onClick={()=>go(index-1)}><ArrowLeft size={18}/></button>
          {index<19 ? <button type="button" className="ui-button ui-button--secondary" disabled={busy}
            onClick={()=>go(index+1)}>Следующий вопрос <ArrowRight size={17}/></button>
            :count.mine<20?<button className="ui-button ui-button--secondary" type="button" disabled={busy}
              onClick={()=>go(startIndex(answers))}>К пропущенным</button>:
              <button type="button" className="ui-button ui-button--secondary" onClick={back}>К темам</button>}
        </div>
      </>}
    </div>
    {leaving && <Modal title="Выйти из карточек?" onClose={()=>leave(false)} footer={<>
      <button type="button" className="ui-button ui-button--primary" onClick={()=>leave(false)}>Остаться</button>
      <button type="button" className="ui-button ui-button--quiet" onClick={close}>Выйти без черновиков</button>
    </>}><p>Неотправленные ответы исчезнут.</p></Modal>}
  </Page>;
}

export default function PairCards({person,role,onChange,example,saveExample}) {
  const [gallery,show]=useState(false);
  const [current,choose]=useState(null);
  const {data,error,refresh}=useCards(person.example||current?null:'/api/pair-cards/'+person.friendship_id,onChange,10000);
  const decks=decksFor(cardDecks,role);
  const name=friendName(person);
  const scores=stand && person.example
    ? Object.fromEntries(decks.map(d=>[d.id,tally(exampleAnswers(anyaCards[d.id],example[d.id]))]))
    : data?.decks;
  const priority=d=>{
    const s=scores?.[d.id];
    if (!s || s.opened===20) return 0;
    if (s.other>s.opened && !person.example) return 3;
    return s.mine?2:1;
  };
  const ordered=[...decks].sort((a,b)=>priority(b)-priority(a));
  const select=deck=>{choose(deck);};
  const tile=d=><Cover key={d.id} deck={d} score={scores?.[d.id]} choose={select} example={person.example}/>;
  return <div className="duo">
    <div className="duo-heading">
      <ClayText as="h2" text="Карточки для двоих"/>
      <button className="duo-all" type="button" onClick={()=>show(true)}>Все {decks.length} <ChevronRight size={15}/></button>
    </div>
    {error && <button type="button" className="duo-reload" onClick={refresh}>Обновить прогресс</button>}
    <div className="duo-strip">{ordered.map(tile)}</div>
    {gallery && <Page title="Карточки для двоих" onBack={()=>show(false)}>
      <div className="duo-library">
        <div className="duo-tag"><strong>Ты и {name}</strong><span>{roles[role]}{stand && person.example?' · пример':''}</span></div>
        <p>В каждой теме 20 вопросов. Каждый отвечает в своём темпе. Ответы видны только после того, как на вопрос ответили оба.</p>
        {[role,'both'].map(group=><section key={group}>
          <h3>{group==='both'?<GalleryHorizontalEnd size={19}/>:role==='partner'?<HeartHandshake size={20}/>:<UsersRound size={20}/>}
            {group==='both'?'Общие темы':role==='partner'?'Про отношения':'Про дружбу'}</h3>
          <div className="duo-grid">{decks.filter(d=>d.audience===group).map(d=>
            <div key={d.id}>{tile(d)}<small>{d.subtitle}</small></div>)}</div>
        </section>)}
      </div>
    </Page>}
    {current && <AnswerPage person={person} role={role} deck={current} onChange={onChange}
      close={()=>{choose(null);onChange();}} example={example[current.id]} saveExample={saveExample}/>}
  </div>;
}
