import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Hammer, House, MessageCircle, Moon, NotebookPen, Rabbit, RefreshCw, Sailboat, Send, Sprout, TreeDeciduous, Volume2, VolumeX } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import { api } from '../../../utils/api';
import { currentUser } from '../../../utils/platform';
import DictationField from '../../diary/DictationField';
import { appendDictated, useDictation } from '../../diary/useDictation';
import { entryDraftKey, readDraft, saveDraft } from '../../diary/drafts';
import { readJourney, setJourney } from '../journey';
import { arrive, buildings, campDraft, changeIsland } from './progress';
import { campGame } from './play';
import crackle from '../../../assets/island/campfire.mp3';
import './island.css';

const icons = { flowers:Sprout, cabin:House, rabbit:Rabbit, boat:Sailboat, tree:TreeDeciduous };
const questions = [
  'Садись у огня. О чём хочется рассказать?',
  'Какой момент дня хочется прожить ещё раз?',
  'Что сегодня отняло больше всего сил?',
  'Когда тебе сегодня было хорошо?',
  'Что хочется оставить у костра, чтобы не нести с собой в завтра?',
];

function Workshop({ state, select }) {
  return <div className="camp-shop">
    <p>Подбрасывай дрова и жарь зефир. За искры можно обустроить остров.</p>
    <strong>У тебя <span>✦</span> {state.sparks}</strong>
    {buildings.map(({id,name,cost,action})=>{
      const owned=state.items.includes(id), shown=owned && !state.hidden.includes(id);
      const Icon=icons[id];
      return <button key={id} type="button" className="camp-row" onClick={()=>select(id)}
        disabled={!owned && state.sparks<cost} data-owned={owned}>
        <Icon size={22} />
        <span>{name}<small>{owned ? (shown ? 'Убрать с острова' : 'Вернуть на остров') : action}</small></span>
        {owned ? (shown ? <Check size={18} /> : <ChevronRight size={18}/>) : <b>✦ {cost}</b>}
      </button>;
    })}
    <small>Остров сохраняется в этом браузере. Каждый новый день у костра добавляет огонёк на берегу.</small>
  </div>;
}

function FireSound({ recording }) {
  const player=useRef(null);
  const [playing,setPlaying]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const sound=player.current;
    const hide=()=>{ if (document.hidden) sound.pause(); };
    document.addEventListener('visibilitychange',hide);
    return ()=>{ sound.pause(); document.removeEventListener('visibilitychange',hide); };
  },[]);
  useEffect(()=>{ if(recording)player.current.pause(); },[recording]);
  function toggle() {
    const sound=player.current;
    if(!sound.paused) { sound.pause(); return; }
    setFailed(false);
    sound.volume=0.69;
    sound.play().catch(e=>{ if(e.name!=='AbortError') setFailed(true); });
  }
  return <>
    <audio ref={player} src={crackle} preload="none" loop onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} />
    <button type="button" className="camp-sound" aria-pressed={playing} disabled={recording}
      onClick={toggle} aria-label={playing?'Выключить треск костра':'Включить треск костра'}>
      {playing?<Volume2 size={18}/>:<VolumeX size={18}/>}
    </button>
    {failed && <span className="camp-award" role="status">Звук недоступен</span>}
  </>;
}

function IslandScene({ engineRef,state,paused,busy,recording,reward,ask,quiet,toggle }) {
  const box=useRef(null);
  const [roasting,roast]=useState(false);
  const [award,setAward]=useState(null);
  const [flat,setFlat]=useState(false);
  useEffect(()=>{
    const game=campGame(box.current,{
      reward(points,title) {
        setAward(last=>({points,title,id:(last?.id||0)+1}));
        reward(old=>({...old,sparks:old.sparks+points}));
      },
      roast, fallback:()=>setFlat(true),
    });
    engineRef.current=game;
    return ()=>{ game.dispose(); engineRef.current=null; };
  },[engineRef,reward]);
  useEffect(()=>{ engineRef.current.sync(state,busy,paused); },[state,busy,paused,engineRef]);

  const wave=()=>{ engineRef.current.wave(); ask(); };
  const toss=()=>engineRef.current.feed();
  const start=()=>engineRef.current.startToast();
  const release=()=>engineRef.current.releaseToast();
  return <>
    <div ref={box} className="camp-scene" role="group" aria-label="Остров с дневничком у костра">
      <canvas aria-hidden="true" />
      {flat && <>
        <i className="camp-flare" aria-hidden="true" />
        <span className="camp-flat-wood" aria-hidden="true" />
        <span className="camp-flat-treat" aria-hidden="true" />
        {state.items.filter(id=>!state.hidden.includes(id)).map(id=>{
          const Icon=icons[id];
          return <span key={id} className={'camp-object camp-object--'+id}><Icon size={20} /></span>;
        })}
      </>}
      <div className="camp-left"><span className="camp-day">День {state.days.length}</span><FireSound recording={recording} /></div>
      <button type="button" className="camp-quiet" onClick={toggle} disabled={recording} aria-pressed={quiet}>
        {quiet?<MessageCircle size={16}/>:<Moon size={16}/>}{quiet?'Поговорить':'Без беседы'}
      </button>
      <button type="button" className="camp-hero" onClick={wave} aria-label="Потрогать дневничок" />
      <button type="button" className="camp-fan" onClick={()=>engineRef.current.stoke()} aria-label="Раздуть костёр" />
      <button type="button" className="camp-log" aria-label="Бросить полено в костёр" onClick={e=>{ if (!e.detail) toss(); }} />
      <div className="camp-heat" aria-hidden="true"><i /></div>
      {award && <span key={award.id} role="status" className="camp-award">{award.title} <b>+{award.points} ✦</b></span>}
      <span className="camp-hint">{roasting?'Сними зефир в золотой зоне':award?'Коснись огня, чтобы раздуть его':'Перетащи полено в костёр'}</span>
    </div>
    <div className="camp-actions">
      <button type="button" className="clay-raised-sm" onClick={toss} disabled={roasting}>
        <i className="camp-wood" aria-hidden="true"/>Подбросить дров
      </button>
      <button type="button" className="clay-raised-sm camp-roast" aria-pressed={roasting}
        onPointerDown={e=>{if(e.isPrimary && e.button===0){ e.currentTarget.setPointerCapture(e.pointerId); start(); }}}
        onPointerUp={release} onPointerCancel={release} onClick={e=>{if(!e.detail)start();}}>
        <i className="camp-treat" aria-hidden="true" />{roasting?'Снять зефир':'Жарить зефир'}
      </button>
    </div>
  </>;
}

export default function Island({ today,go,back }) {
  const engineRef=useRef(null);
  const [state,setState]=useState(()=>arrive(readJourney().island,today));
  const [quiet,silence]=useState(false);
  const [panel,setPanel]=useState('');
  const [prompt,ask]=useState(0);
  const [note,setNote]=useState('');
  const [turns,setTurns]=useState([]);
  const [includeWeek,setWeek]=useState(false);
  const [busy,wait]=useState(false);
  const [error,setError]=useState('');
  const [temporary,setTemporary]=useState(false);
  const dictation=useDictation(text=>setNote(old=>appendDictated(old,text)));
  const last=turns.at(-1);
  const writing=dictation.busy || busy;
  const hasText=!!(note.trim() || last);
  const close=()=>setPanel('');
  useBackHandler(Boolean(hasText || writing),()=>setPanel('leave'));

  useEffect(()=>{
    const saved=setJourney({island:state});
    if(!saved) queueMicrotask(()=>setTemporary(true));
  },[state]);

  function select(id) {
    const next=changeIsland(state,id);
    if(next===state) return;
    if(!next.hidden.includes(id)) engineRef.current.build(id);
    setState(next);
    close();
  }
  async function send() {
    const words=note.trim();
    if (!words || writing || words.length>4000) return;
    wait(true);
    setError('');
    try {
      const result=await api('/api/campfire',{ method:'POST', body:{
        today,words,include_week:includeWeek,
        history:turns.slice(-5).map(({words,reply})=>({words,reply})),
      }});
      setTurns(old=>[...old,{words, reply:result.reply, summary:result.summary}]);
      setNote('');
      engineRef.current?.wave();
    } catch (e) {
      if(e.status===429) setError('На сегодня ответы ИИ закончились. Играть и писать можно дальше.');
      else if(e.status===422 && typeof e.message==='string') setError(e.message);
      else setError('Сейчас ИИ не отвечает. Текст остался здесь. Попробуй ещё раз или перенеси его в черновик.');
    } finally { wait(false); }
  }
  function draft() {
    const key=entryDraftKey(today);
    const owner=currentUser()?.id || 'current';
    const text=campDraft(readDraft(owner,key),turns,note);
    if(!saveDraft(owner,key,text)) {
      close();
      setError('Не удалось создать черновик. Скопируй свои слова перед выходом.');
      return;
    }
    go({tab:'diary',date:today,compose:true,freshDraft:true});
  }
  const another=()=>ask(n=>(n+1)%questions.length);
  const message=busy ? 'Слушаю тебя…' : dictation.busy ? 'Я рядом. Говори, сколько хочется.' : last?.reply || questions[prompt];
  return <section className="camp" data-quiet={quiet}>
    <header>
      <h2><ClayText text="Мой остров" /></h2>
      <button type="button" className="camp-build clay-raised-sm" onClick={()=>setPanel('build')}>
        <Hammer size={18} />Строить <b>✦ {state.sparks}</b>
      </button>
    </header>
    <IslandScene engineRef={engineRef} state={state} reward={setState} paused={!!panel} busy={writing}
      ask={another} quiet={quiet} recording={dictation.busy} toggle={()=>silence(!quiet)} />
    {temporary && <small role="status">Браузер не сохранил остров. Он останется до закрытия страницы.</small>}
    {!quiet && <section className="camp-talk">
      <div className="camp-speech">
        <p aria-live="polite">{message}</p>
        {!last && !writing && <button type="button" aria-label="Другой вопрос" onClick={another}><RefreshCw size={17} /></button>}
      </div>
      <div className="quick-entry">
        <DictationField dictation={dictation} disabled={busy} action={
          <button type="button" onClick={send} disabled={!note.trim() || writing || note.trim().length>4000}
            className="ui-button ui-button--primary"><Send size={17}/> Сказать ИИ</button>}>
          <div className="entry-input">
            <textarea className="ui-input" value={note} rows={note?3:1} placeholder="Можно просто выговориться…"
              aria-label="Рассказать дневнику" readOnly={writing} onChange={e=>{setNote(e.target.value); setError('');}}/>
          </div>
        </DictationField>
      </div>
      {note.trim().length>4000 && <small>Для ответа ИИ оставь до 4000 знаков. В черновик можно перенести весь текст.</small>}
      {error && <p role="alert">{error}</p>}
      <label className="camp-memory">
        <input type="checkbox" checked={includeWeek} disabled={writing} onChange={e=>setWeek(e.target.checked)}/>
        Учесть записи дневника за 7 дней
      </label>
      {hasText && <button type="button" className="camp-history" disabled={writing} onClick={last?()=>setPanel('story'):draft}>
        <NotebookPen size={18}/>{last?'Наш разговор и итог':'Мои слова в черновик'} <ChevronRight size={16}/>
      </button>}
    </section>}
    {panel==='build' && <Modal title="Обустрой остров" onClose={close}>
      <Workshop state={state} select={select} />
    </Modal>}
    {panel==='story' && <Modal title="Вечер у костра" onClose={close} footer={
      <button type="button" className="ui-button ui-button--primary" onClick={draft}>Мои слова в черновик</button>}>
      <div className="camp-summary"><strong>Что услышал дневник</strong><p>{last.summary}</p></div>
      {turns.map((turn,i)=><div className="camp-turn" key={i}>
        <p>{turn.words}</p><p>{turn.reply}</p>
      </div>)}
      {!!note.trim() && <p className="camp-unsent">{note}</p>}
      <small>В черновик попадут только твои слова, без ответов ИИ.</small>
    </Modal>}
    {panel==='leave' && <Modal title="Выйти с острова?" onClose={close} footer={<>
      <button type="button" className="ui-button ui-button--primary" onClick={close}>Остаться у костра</button>
      {hasText && !writing && <button type="button" className="ui-button ui-button--secondary" onClick={draft}>Мои слова в черновик</button>}
      <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без записи</button>
    </>}>
      <p>Беседа исчезнет после выхода. {temporary?'':'Искры и постройки останутся на острове.'}</p>
    </Modal>}
  </section>;
}
