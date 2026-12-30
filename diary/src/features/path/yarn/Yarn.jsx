import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { NotebookPen, Check, ChevronRight, Heart, Plus, Star, Trash2, Undo2 } from 'lucide-react';
import ClayText from '../../../components/ClayText';
import { lazyScreen } from '../../../components/lazyScreen';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import { readJourney, setJourney } from '../journey';
import { inspectMoment, stages } from './questions';
import { heartsForDay, pattern, threads } from './thread';
import { makePlayer } from './player';
import MomentSummary from '../MomentSummary';
import { stitches } from './stitches';
import KnotBoard from './KnotBoard';
import FinishSeam from './FinishSeam';
import { chapters, chapter, cordColors, puzzleSeed, seam } from './weave';
import './yarn.css';
import './knots.css';
import { diaryText } from './diaryText';
import { OwnWords } from './YarnDiary';
import GameDraft from '../GameDraft';

const stand = import.meta.env.BASE_URL === '/test/';
const StrandPlay=stand ? lazyScreen(()=>import('./StrandPlay')) : null;
if (stand) import('./diary.css');

function Loop({ color }) {
  return <svg viewBox="0 0 34 24" className="yarn-loop" aria-hidden="true">
    <path d="M1 17C12 18 26 10 20 4C13 -2 5 17 20 19Q26 20 32 12"
      fill="none" stroke={color} strokeLinecap="round" strokeWidth="4.3"/>
  </svg>;
}

function ThreadChoices({ route, step, player, choose, more }) {
  const grip=useRef(null);
  const options=threads(step).slice(0,step.choices.length);
  const full=options.some(c=>c.label.length>30);
  function down(e,id) {
    if(!e.isPrimary || e.button!==0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current={pointer:e.pointerId,x:e.clientX,preview:pattern([...route,id]),moved:false};
  }
  function move(e) {
    const g=grip.current;
    if(g?.pointer!==e.pointerId) return;
    const dx=e.clientX-g.x;
    if(!g.moved && Math.abs(dx)<7) return;
    g.moved=true;
    const fraction=Math.min(1,Math.abs(dx)/62);
    e.currentTarget.style.setProperty('--shift', Math.sign(dx)*fraction*23+'px');
    player.current.set(g.preview,fraction*.82);
  }
  function release(e,id) {
    const g=grip.current;
    if(g?.pointer!==e.pointerId) return;
    g.pointer=null;
    e.currentTarget.style.removeProperty('--shift');
    if(!g.moved)return;
    if(id!=null && Math.abs(e.clientX-g.x)>=40) choose(id);
    else player.current.set(pattern(route));
  }

  return <>
    <div className="yarn-choices" data-full={full}>
      {options.map(({id,color,label})=><button type="button" className="yarn-option" key={id}
        aria-label={label} onPointerDown={e=>down(e,id)} onPointerMove={move}
        onPointerUp={e=>release(e,id)} onPointerCancel={e=>release(e)} onLostPointerCapture={e=>release(e)}
        onClick={e=>{ if (!grip.current?.moved || !e.detail) choose(id); }}>
        <Loop color={color} />
        {step.meter && id!=='unknown' ? label.split(' · ').at(-1) : label}
      </button>)}
    </div>
    {!!step.more.length && <button className="yarn-link" type="button" onClick={more}>
      {step.id==='feel'?'Другие чувства':'Другие варианты'} <ChevronRight size={16}/>
    </button>}
  </>;
}

function MiniHeart({ path }) {
  const rows=pattern(path);
  return <svg className="yarn-mini" viewBox="0 0 170 150" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5.6" aria-hidden="true">
    {rows.map(({from,to,color})=>{
      const row=stitches.slice(Math.ceil(from*stitches.length),Math.ceil(to*stitches.length));
      const d=row.map(([x,y])=>'M'+Math.round(82+x*100)+' '+Math.round(68-y*100)+'l3 9 3 -9').join(' ');
      return <path key={from} d={d} stroke={color}/>;
    })}
  </svg>;
}

function readAlbum(today) {
  const saved = readJourney().yarn;
  return heartsForDay(saved, today).map(path => {
    const words = stand && saved.words?.[saved.hearts.indexOf(path)];
    return { path, words: {
      event: typeof words?.event === 'string' ? words.event : '',
      thought: typeof words?.thought === 'string' ? words.thought : '',
    } };
  });
}

function Album({ hearts, remove, close, today, go }) {
  const [detail,show]=useState(null);
  const [confirm,ask]=useState(false);
  return <Modal title="Сердечки дня" onClose={close}>
    {detail===null ? <div className="yarn-list">{hearts.map(({path,words},i)=>{
      const {rows}=inspectMoment(path);
      return <button type="button" className="yarn-option" key={i} onClick={()=>show(i)}>
        <MiniHeart path={path} /><span>{words.event ? words.event.slice(0,60) : rows[2].label}<small>{rows[0].label} · {rows[1].label}</small></span><ChevronRight size={17}/>
      </button>;
    })}</div> : <>
      <MiniHeart path={hearts[detail].path} />
      {stand ? <GameDraft today={today} go={go}
        text={diaryText(inspectMoment(hearts[detail].path),hearts[detail].words.thought,hearts[detail].words.event)} />
        : <MomentSummary className="yarn-recap" moment={inspectMoment(hearts[detail].path)} />}
      {confirm ? <div className="yarn-list">
        <p>Удалить это сердечко вместе с ответами?</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={()=>{remove(detail);close();}}>Удалить</button>
        <button type="button" className="yarn-link" onClick={()=>ask(false)}>Отмена</button>
      </div> : <>
        <button className="yarn-link" type="button" onClick={()=>show(null)}>Ко всем сердечкам</button>
        <button className="yarn-link" type="button" onClick={()=>ask(true)}><Trash2 size={16}/>Удалить</button>
      </>}
    </>}
  </Modal>;
}

export default function Yarn({ today, back, go, sourceNote }) {
  const [quick,setQuick]=useState(false);
  const [words,setWords]=useState({});
  const [run,newGame]=useState(0);
  const [retry,replay]=useState(null);
  const [scores,setScores]=useState([]);
  const [sewn,stitch]=useState(0);
  const [route,setRoute]=useState([]);
  const [panel,setPanel]=useState(null);
  const [hearts,setHearts]=useState(()=>readAlbum(today));
  const [temporary,setTemporary]=useState(false);
  const [kept,setKept]=useState(false);
  const stage=useRef(null);
  const player=useRef(null);
  const rows=useMemo(()=>pattern(route),[route]);
  const moment=inspectMoment(route);
  const {step}=moment;
  const level=retry??chapter(step);
  const threaded=!!(StrandPlay && step && !quick && retry===null);
  const playing=!quick && (retry!==null || (step && scores.length<=level));
  const text=stand ? diaryText(moment,words.thought,words.event) : '';
  const draft=text && <GameDraft today={today} go={go} text={text} sourceNote={sourceNote} />;
  const round=scores[retry];
  const result=round ?? scores[level];
  const colors=useMemo(()=>result?.colors??cordColors(rows),[result,rows]);
  const seed=result?.seed??puzzleSeed(run,route);
  const threadByLevel=[];
  moment.rows.forEach(({key},i)=>{threadByLevel[chapter({id:key})]=rows[i].color;});
  const total=scores.reduce((n,score)=>n+score.stars,0);
  const finished=(!step && quick) || sewn===seam.length;
  const close=()=>setPanel(null);
  const last=moment.rows.at(-1);
  const percent=Math.round((rows.at(-1)?.to ?? 0)*100);
  const leave=()=>setPanel('leave');
  useBackHandler(!!round || ((scores.length>0 || (quick && !!last)) && !kept),round?()=>replay(null):leave);

  useEffect(()=>{
    const saved=readJourney().yarn;
    if(saved && saved.day!==today) setJourney({yarn:null});
  },[today]);
  useLayoutEffect(()=>{
    if(threaded)return;
    const engine=makePlayer(stage.current);
    player.current=engine;
    return ()=>{engine.dispose();player.current=null;};
  },[threaded]);
  useLayoutEffect(()=>{
    player.current?.set(rows);
  },[rows,threaded]);
  useLayoutEffect(()=>{
    stage.current?.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[rows,kept,playing,finished,threaded]);
  useLayoutEffect(()=>{player.current?.pause(!!panel);},[panel,threaded]);

  function solved(score) {
    if(!round) setScores([...scores,{...score,seed,colors}]);
    else {
      if(score.moves<round.moves) {
        setScores(scores.map((s,i)=>i===retry?{...s,...score}:s));
      }
      replay(null);
    }
  }
  function choose(id) {
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
    if(stand && (step.id==='event' || step.id==='thought')) {
      if(id===(step.id==='event' ? 'other' : 'own')) {
        player.current?.set(rows);
        setPanel('words');
        return;
      }
      setWords({...words,[step.id]:''});
    }
    setRoute([...route,id]);
    close();
  }
  function updateHearts(next) {
    const saved=setJourney({yarn:{
      day:today, hearts:next.map(h=>h.path),
      ...(stand && { words:next.map(h=>h.words) }),
    }});
    setTemporary(!saved);
    setHearts(next);
  }
  function rewind(i) {
    const next=route.slice(0,i);
    if(stand) {
      // При правке текущей фразы оставляем её в поле. При смене контекста забываем.
      const current=inspectMoment(next).step.id;
      if(current==='topic' || current==='place') setWords({});
      if(current==='event') setWords({event:words.event});
    }
    setRoute(next);
    stitch(0);
    setScores(scores.slice(0,chapter(inspectMoment(next).step)+1));
  }
  function again() {
    setKept(false);
    setQuick(false);
    setWords({});
    setRoute([]);
    setScores([]);
    stitch(0);
    newGame(run+1);
  }

  const summary=stand ? {...moment,rows:moment.rows.map(row=>words[row.key] ? {...row,label:words[row.key]} : row)} : moment;
  const recap=<MomentSummary className="yarn-recap" moment={summary} edit={kept?null:rewind} />;

  return <section className="yarn" data-diary={stand || undefined} data-strand={threaded || undefined}>
    {threaded ? <StrandPlay moment={moment} rows={rows} level={level} seed={seed} colors={colors}
      result={result} stars={total} onSolved={solved} choose={choose} paused={!!panel}>
      {!last && <button type="button" className="yarn-link" onClick={()=>setQuick(true)}>Сразу к вопросам <ChevronRight size={17}/></button>}
      {!last && hearts.length>0 && <button type="button" className="yarn-pill" aria-label="Сердечки дня" onClick={()=>setPanel('album')}>
        <Heart size={16} fill="#fa8186" color="#fa8186"/>{hearts.length}
      </button>}
      {text && <button type="button" className="yarn-pill" data-preview onClick={()=>setPanel('draft')}>
        <NotebookPen size={17}/>Черновик
      </button>}
      {last && <button type="button" className="yarn-pill" aria-label="Изменить ответ" onClick={()=>rewind(-1)}>
        <Undo2 size={17}/>Изменить ответ
      </button>}
    </StrandPlay> : <>
    <header>
      <h2><ClayText text={stand && (!last || !step) && !round ? 'Выговориться' : 'Клубок'} /></h2>
      {!last && hearts.length>0 && <button type="button" className="yarn-pill" aria-label="Сердечки дня" onClick={()=>setPanel('album')}>
        <Heart size={16} fill="#fa8186" color="#fa8186"/>{hearts.length}
      </button>}
      {round && <button type="button" className="yarn-pill" onClick={()=>replay(null)}>К итогам</button>}
      {text && step && !round && <button type="button" className="yarn-pill" data-preview onClick={()=>setPanel('draft')}>
        <NotebookPen size={17}/>Черновик
      </button>}
      {!round && last && !kept && <button type="button" className="yarn-pill" aria-label="Изменить ответ" onClick={()=>rewind(-1)}>
        <Undo2 size={17}/>{!text && 'Изменить ответ'}
      </button>}
    </header>
    <div className="knot-journey" data-done={stand && !step && finished && !playing} data-compact={!!playing} data-final={!step && !playing}>
      <div className="knot-title">
        <div>
          <strong>{quick ? (step ? chapters[level][0] : 'Черновик готов') :
            step || round ? 'Узел '+(level+1)+' из '+chapters.length : 'Все узлы распутаны'}</strong>
          {!quick && <span aria-label={'Звёзд '+total+' из 18'}><Star size={18} fill="#ffce53"/>{total}/18</span>}
        </div>
        <div className="knot-progress" aria-hidden="true">{chapters.map(([name],i)=>
          <i key={name} data-current={i===level} style={(scores[i] || (quick && threadByLevel[i])) ? {background:threadByLevel[i]??'#ffd36c'} : undefined}/>)}</div>
        {playing && <h3>{!level?'Распутай день':chapters[level][0]}</h3>}
      </div>
      <div className="yarn-stage" data-hoop={stand && !step && !playing || undefined} ref={stage} role={step?'img':undefined} aria-label={step?'Сердечко вышито на '+percent+'%':undefined}>
        <canvas aria-hidden="true"/><canvas aria-hidden="true"/>
        {!step && !playing && !quick && <FinishSeam count={sewn} stitch={stitch}/>}
      </div>
    </div>
    {playing ? <>
      {!round && last && <span className="knot-memory"><Loop color={colors[0]}/>{words[last.key]?.slice(0,55) || last.label}</span>}
      <KnotBoard key={run+'-'+level} level={level} seed={seed} colors={colors}
        replay={!!round} onSolved={solved}/>
    </> : step ? <>
      <div className="yarn-meter">
        <span>{stages[step.stage]}</span><div><i style={{width:percent+'%'}}/></div><b>{percent}%</b>
      </div>
      <div className="yarn-question" aria-live="polite" aria-atomic="true">
        {last && <span>{words[last.key]?.slice(0,55) || last.label}</span>}
        <h3>{step.question}</h3>
      </div>
      <ThreadChoices key={step.id} step={step} route={route} player={player} choose={choose} more={()=>setPanel('more')} />
      {stand && !last && quick && <button type="button" className="yarn-link" onClick={()=>setQuick(false)}>К клубкам</button>}
      {!last && <p className="yarn-hint">{stand ? 'Выбери ответ. После третьего вопроса можно открыть черновик.' :
        'Выбери ответ. Его цвет вплетётся в сердечко и появится в следующем узле.'}</p>}
    </> : !finished ? <div className="knot-final">
      <h3>Закрепи золотую нить</h3>
      <p className="yarn-hint">Веди пальцем по огонькам вдоль сердца или нажимай на них по одному.</p>
      <strong role="status">Стежков {sewn} из {seam.length}</strong>
      {stand && <button type="button" className="ui-button ui-button--primary" onClick={()=>stitch(seam.length)}>К черновику</button>}
    </div> : <>
      {(!quick || kept) && <h3 role="status">{kept ? 'Сердечко сохранено' : stand ? 'Черновик готов' : 'Твоё сердечко готово!'}</h3>}
      {draft}
      {stand && !kept && <details><summary>Изменить ответы</summary>{recap}</details>}
      {!quick && <div className="knot-results">
        <p>Переиграй любой узел. Ответы останутся прежними.</p>
        <div>{scores.map(({stars,moves},i)=><button type="button" key={i} className="yarn-pill"
          aria-label={'Повторить узел '+(i+1)+', звёзд '+stars+', ходов '+moves} onClick={()=>replay(i)}>
          {i+1}
          <span>{[1,2,3].map(n=><Star key={n} size={11} fill={stars>=n?'#ffcd56':'none'} />)}</span>
        </button>)}</div>
      </div>}
      {!stand && recap}
      {kept ? <>
        {temporary && <p className="yarn-hint">Браузер заблокировал сохранение. Сердечко доступно до перезагрузки.</p>}
        <button type="button" className={stand ? 'ui-button ui-button--secondary' : 'ui-button ui-button--primary'} onClick={again}><Plus size={18}/>Ещё один момент</button>
        <button className="yarn-link" type="button" onClick={back}><Check size={18}/>Готово</button>
      </> : <>
        <button type="button" className={stand ? 'ui-button ui-button--secondary' : 'ui-button ui-button--primary'}
          onClick={()=>{updateHearts([...hearts,{path:route,words}]);setKept(true);}}>
          <Heart size={19}/>Сохранить сердечко
        </button>
        <p className="yarn-hint">{stand ? 'Сердечко с ответами останется в этом браузере до следующего дня.' : 'Ответы останутся в этом браузере до первого входа в «Клубок» в другой день.'}</p>
        <button type="button" className="yarn-link" onClick={back}>Завершить без сохранения</button>
      </>}
    </>}
    </>}
    {stand && panel==='words' && <OwnWords event={step.id==='event'} initial={words[step.id] || ''} close={close} accept={value=>{
      setWords({...words,[step.id]:value});
      setRoute([...route,step.id==='event'?'other':'own']);
      close();
    }} />}
    {stand && panel==='draft' && <Modal title="Черновик записи" onClose={close}>
      {draft}
      <button type="button" className="yarn-link" onClick={close}>{quick?'К вопросам':'Продолжить игру'}</button>
    </Modal>}
    {panel==='album' && <Album today={today} go={go} hearts={hearts} remove={index=>updateHearts(hearts.filter((_,i)=>i!==index))} close={close} />}
    {panel==='more' && <Modal title={step.question} onClose={close}>
      <div className="yarn-list">{threads(step).slice(step.choices.length).map(c=>
        <button type="button" key={c.id} className="yarn-option" onClick={()=>choose(c.id)}><Loop color={c.color}/>{c.label}</button>)}</div>
    </Modal>}
    {panel==='leave' && <Modal title="Закончить разбор?" onClose={close} footer={<>
      {text && <button type="button" className="ui-button ui-button--secondary" onClick={()=>setPanel('draft')}>Открыть черновик</button>}
      <button type="button" className="ui-button ui-button--primary" onClick={close}>Продолжить</button>
      <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без сохранения</button>
    </>}><p>Ответы об этом моменте исчезнут. Сохранённые сердечки останутся.</p></Modal>}
  </section>;
}
