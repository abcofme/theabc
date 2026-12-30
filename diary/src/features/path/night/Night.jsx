import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, BookHeart, ChevronRight, Moon, NotebookPen, RotateCcw, Sun, Undo2 } from 'lucide-react';
import Modal from '../../../components/Modal';
import { useBackHandler } from '../../../navigation/backStack';
import DictationField from '../../diary/DictationField';
import { appendDictated, useDictation } from '../../diary/useDictation';
import GameDraft from '../GameDraft';
import { COLS, makeTiles, collect, hint } from './tiles';
import { newBoard } from './blocks';
import BlockPlay from './BlockPlay';
import { nightStory, promptFor, selectAnswer } from './story';
import { markNightDraft } from './link';
import work from '../../../assets/intro/topic-work.webp';
import chat from '../../../assets/bonuses/report_effective_reactions.webp';
import plans from '../../../assets/reports/memory-calendar.webp';
import feeling from '../../../assets/reports/my-values.webp';
import send from '../../../assets/icons/send.webp';
import thought from '../../../assets/icons/brain.webp';
import friend from '../../../assets/pairs/friendship.webp';
import trip from '../../../assets/pairs/adventures.webp';
import cup from '../../../assets/pairs/everyday.webp';
import quiet from '../../../assets/pairs/dreams.webp';
import './night.css';

const images=[
  [work,chat,plans,feeling],
  [[send,work,thought],[chat,thought,friend],[thought,plans,work],[friend,feeling,trip],[thought,plans,chat]],
  [trip,cup,plans,quiet],
];

const targets=[9,12,15];
const names=['Звёздочка','Сердечко','Капля','Клевер'];
const empty=[];

function NightSky({ tiles, playing, progress, highlight }) {
  const ref=useRef(null);
  const scene=useRef(null);
  const pose=useRef(null);
  const [live,ready]=useState(false);
  useLayoutEffect(()=>{
    pose.current=[tiles,playing,progress,highlight];
    scene.current?.update(...pose.current);
  },[tiles,playing,progress,highlight]);
  useEffect(()=>{
    const canvas=ref.current;
    let active=true;
    function clear() {
      active=false;
      canvas.removeEventListener('webglcontextlost',lost);
      scene.current?.dispose();
      scene.current=null;
    }
    function lost() {
      clear();
      ready(false);
    }
    if (!window.WebGL2RenderingContext || !window.IntersectionObserver) return;
    canvas.addEventListener('webglcontextlost',lost);
    import('./sky').then(({createSky})=>{
      if(!active)return;
      scene.current=createSky(canvas,()=>ready(true));
      scene.current?.update(...pose.current);
    }).catch(lost);
    return clear;
  },[]);
  return <canvas className="night-sky" data-live={live} ref={ref} aria-hidden="true" width="632" height="763" />;
}

function Words({ title, initial, accept, close }) {
  const [value,setValue]=useState(initial);
  const voice=useDictation(text=>setValue(prev=>appendDictated(prev,text).slice(0,2000)));
  return <Modal title={title} onClose={close} footer={
    <button className="ui-button ui-button--primary" type="button" disabled={!value.trim() || voice.busy}
      onClick={()=>accept(value)}>Готово</button>
  }>
    <DictationField dictation={voice}>
      <textarea className="ui-input" aria-label="Своими словами" rows={4} value={value}
        readOnly={voice.busy} maxLength={2000} placeholder="Напиши или надиктуй свою фразу"
        onChange={event=>setValue(event.target.value)} />
    </DictationField>
  </Modal>;
}

function Puzzle({ tiles, setTiles, goal, onFinish, onProgress, highlight, focusHint }) {
  const [feedback,show]=useState(null);
  const [blocked,block]=useState(false);
  const timer=useRef(null);
  useEffect(()=>{
    const n=setTimeout(()=>focusHint(true),2200);
    return ()=>clearTimeout(n);
  },[tiles,focusHint]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  function choose(i) {
    if(blocked)return;
    const move=collect(tiles,i);
    if(!move) {
      focusHint(true);
      show({index:i,kind:'single'});
      window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
      return;
    }
    const size=move.removed.length;
    const done=size>=goal;
    block(true);
    focusHint(false);
    setTiles(move.tiles);
    onProgress(size);
    show({index:i,kind:'hit',size});
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light');
    clearTimeout(timer.current);
    timer.current=setTimeout(()=>{
      if(done)onFinish();
      else block(false);
    },done?680:310);
  }

  return <>
    <div className="sleep-grid" role="group" aria-label="Нажимай на группы одинаковых фигурок">
      {tiles.map((tile,i)=><button type="button" key={i} aria-disabled={blocked}
        aria-label={names[tile.kind]+', ряд '+(1+Math.floor(i/COLS))+', столбец '+(1+i%COLS)}
        data-kind={tile.kind} data-hint={highlight.includes(i)} aria-description={highlight.includes(i) ? 'Можно собрать' : undefined} onClick={()=>choose(i)}>
        <span aria-hidden="true" key={tile.id} className="sleep-toy"/>
      </button>)}
      {feedback?.kind==='hit' && <b key={tiles.at(-1).id+'-'+goal} aria-hidden="true" className="sleep-plus"
        style={{left:(feedback.index%COLS+.5)*100/COLS+'%',top:(Math.floor(feedback.index/COLS)+.5)*20+'%'}}>
        +{feedback.size}</b>}
    </div>
    <div className="sleep-tip" aria-live="polite">
      {goal<=0 ? 'Пора записать мысль' : feedback?.kind==='single' ?
        'Нажми на подсвеченную группу' : 'Нажимай на одинаковые фигуры рядом'}
    </div>
  </>;
}

export default function Night({ today, open, go, back, sourceNote }) {
  const [answers,write]=useState([]);
  const [blocks,chooseBlocks]=useState(true);
  const [board,setBoard]=useState(newBoard);
  const [tiles,setTiles]=useState(makeTiles);
  const [total,score]=useState(0);
  const [focus,focusHint]=useState(false);
  const [quick,hurry]=useState(false);
  const [scene,show]=useState('play');
  const [panel,setPanel]=useState(null);
  const [edit,revise]=useState(null);
  const [playAgain,repeat]=useState(false);
  const root=useRef(null);
  const index=edit ?? answers.length;
  const question=promptFor(index,answers[0]?.choice);
  const current=answers[index];
  const art=index===1 ? images[1][answers[0].choice] ?? images[1][4] : images[index];
  const playing=scene==='play';
  const highlight=useMemo(()=>focus && playing ? hint(tiles) : empty,[tiles,focus,playing]);
  const text=nightStory(answers);
  const action=answers[2]?.choice>=0 ? answers[2].text : '';
  const target=targets[answers.length] ?? targets[2];
  const goal=Math.max(0,target-total);
  const close=()=>setPanel(null);

  useLayoutEffect(()=>{
    root.current?.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[scene,index,blocks]);
  const recap=()=>{
    revise(null);
    repeat(false);
    show('story');
    close();
  };
  useBackHandler(!!answers.length || scene==='ask',()=>{
    if(edit!==null || playAgain) recap();
    else if(answers.length) setPanel('leave');
    else { hurry(false); focusHint(false); score(0); show('play'); }
  });

  function answer(choice,own) {
    const next=selectAnswer(answers,index,choice,own);
    write(next);
    close();
    score(0);
    focusHint(false);
    if(next.length===3 || edit!==null) recap();
    else {
      revise(null);
      show(quick ? 'ask':'play');
    }
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
  }
  function finish() {
    if(playAgain) recap();
    else show('ask');
  }
  const draft=<GameDraft today={today} go={go} text={text} sourceNote={sourceNote}
    link={owner=>markNightDraft(owner,today,text,action)} question="Что хочется оставить в дневнике перед сном?" />;

  return <section className="bedtime" ref={root} data-play={playing} data-blocks={playing && blocks}>
    {playing && blocks ? <BlockPlay board={board} setBoard={setBoard} progress={answers.length/3}
      onFinish={finish} free={playAgain}/> : <div className="sleep-stage">
      <header className="sleep-title">
        <h2>Перед сном</h2>
        <div className="sleep-lights" role="img" aria-label={'Ответов в черновике '+answers.length+' из 3'}>
          {targets.map((_,i)=><i key={i} data-filled={i<answers.length} data-current={i===index}/>)}
        </div>
        <strong role="status">{playing ? (goal ? <>{total ? 'Осталось' : 'Собери'} <b>{goal}</b> {total ? '' : 'фигурок'}</> : 'Получилось!') :
          scene==='story' ? 'Черновик готов' : index===1 && answers[0]?.choice===3 ? 'На память' : ['Мысль','До утра','Завтра'][index]}</strong>
      </header>
      <NightSky tiles={tiles} playing={playing} progress={Math.min(1,(answers.length+(playing ? 1-goal/target : 0))/3)} highlight={highlight}/>
      {playing && <Puzzle tiles={tiles} setTiles={setTiles} goal={goal} onFinish={finish}
        focusHint={focusHint} highlight={highlight} onProgress={count=>score(n=>n+count)}/>}
    </div>}
    {playing && <div className="sleep-path">
      {!answers.length && <p>{blocks ? 'Линия откроет вопрос для дневника' : 'Из твоих ответов соберу запись в дневник.'}</p>}
      <div>
        {playAgain ? <button type="button" className="sleep-gold" onClick={recap}>К черновику</button> : <>
          <button type="button" className="sleep-shortcut" onClick={()=>{hurry(true);show('ask');}}>
            {text ? 'К вопросу' : 'Сразу к вопросам'}<ChevronRight size={17}/></button>
          {text ? <button type="button" onClick={recap}><NotebookPen size={17}/>Черновик</button>
            : <button type="button" onClick={()=>open('morning')}><Sun size={18}/>Как спалось?</button>}
        </>}
      </div>
      {!playAgain && <button type="button" className="night-variant" onClick={()=>chooseBlocks(!blocks)}>
        <ArrowLeftRight size={17}/>{blocks ? 'Играть в «Пары»' : 'Играть в «Блоки»'}
      </button>}
    </div>}
    {scene==='ask' && <div key={index} className="sleep-choice">
      <h3>{question.title}</h3>
      {question.choices.map(([label],i)=><button type="button" key={i} className="sleep-option"
        aria-pressed={i===current?.choice} onClick={()=>answer(i)}><img alt="" src={art[i]} width="40" height="40"/><span>{label}</span><ChevronRight size={19}/></button>)}
      <button type="button" className="sleep-gold" onClick={()=>setPanel('words')}>
        <NotebookPen size={19}/>Своими словами</button>
      {text && <button type="button" className="sleep-link" onClick={recap}>
        <BookHeart size={17}/>{edit!==null ? 'Вернуться к черновику' : 'Открыть черновик'}</button>}
    </div>}
    {scene==='story' && <div className="sleep-story">
      {draft}
      {answers.length<3 && <button type="button" className="sleep-option" onClick={()=>show('ask')}>
        Ещё один вопрос<ArrowRight size={19}/></button>}
      <div className="sleep-links">
        <button type="button" onClick={()=>setPanel('edit')}><Undo2 size={16}/>Изменить ответ</button>
        <button type="button" onClick={()=>{score(0);focusHint(false);repeat(true);show('play');}}><RotateCcw size={16}/>Ещё поиграть</button>
      </div>
      <button type="button" className="sleep-link" onClick={()=>setPanel('leave')}><Moon size={16}/>На сегодня всё</button>
    </div>}
    {panel==='words' && <Words title={question.title} initial={current?.choice===-1?current.text:''}
      accept={value=>answer(-1,value)} close={close} />}
    {panel==='edit' && <Modal title="Какой ответ изменить?" onClose={close}>
      <div className="sleep-choice">
        {answers.map((answer,i)=><button className="sleep-option" key={i} type="button"
          onClick={()=>{revise(i);show('ask');close();}}>{answer.text}<ChevronRight size={18}/></button>)}
      </div>
    </Modal>}
    {panel==='leave' && <Modal title="Выйти из игры?" onClose={close}>
      <div className="sleep-choice">
        <p>Ответы не сохранятся, если не перенести их в дневник.</p>
        <button type="button" className="ui-button ui-button--primary" onClick={recap}>К черновику</button>
        <button type="button" className="ui-button ui-button--secondary" onClick={close}>Продолжить</button>
        <button type="button" className="ui-button ui-button--quiet" onClick={back}>Выйти без сохранения</button>
      </div>
    </Modal>}
  </section>;
}
