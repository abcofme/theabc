import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useBackHandler } from '../../../navigation/backStack';
import KnotBoard from './KnotBoard';
import YarnGuide from './YarnGuide';
import { makePlayer } from './player';
import { chapters } from './weave';
import { lineStep } from './lineSteps';
import { lineArt } from './lineArt';
import './strand.css';

function OnThread({ moment, question, score, choose, fly, busy, fresh }) {
  const [page,show]=useState(0);
  const {pages,choices}=question;
  const options=pages[page].map(i=>choices[i]);
  const turn=by=>show(n=>(n+by+pages.length)%pages.length);
  const group=useRef(null);
  useLayoutEffect(()=>{
    group.current.focus({preventScroll:true});
  },[]);
  return <div className="strand-picks" data-fresh={fresh && page===0} ref={group} tabIndex={-1}
    role="group" aria-label={question.title}>
    <div className="strand-earned" role="status">
      <div aria-label={'Звёзд за узел '+score.stars+' из 3'}>
        {[1,2,3].map(n=><Star key={n} size={22} fill={score.stars>=n?'#ffcd56':'none'} />)}
      </div>
      Выбери ответ на нити
    </div>
    <div className="strand-options" data-count={options.length} aria-live="polite">
      {options.map((option,i)=><button type="button" className="strand-option" key={i}
        style={{'--n':i}} disabled={busy} data-answer={option.id}
        onClick={event=>option.own ? choose(option.id) : fly(option.id,event.currentTarget)}>
        <span><img src={lineArt(moment,option)} draggable="false" alt=""/></span>
        <b>{option.label}</b>
      </button>)}
    </div>
    {pages.length>1 && <div className="strand-pages">
      <button type="button" disabled={busy} aria-label="Предыдущие варианты" onClick={()=>turn(-1)}><ChevronLeft/></button>
      <button type="button" disabled={busy} onClick={()=>turn(1)}>Ещё варианты · {page+1}/{pages.length}<ChevronRight/></button>
    </div>}
  </div>;
}

export default function StrandPlay({ moment, rows, level, seed, colors, result, stars, onSolved, choose, paused, children }) {
  const stage=useRef(null);
  const player=useRef(null);
  const timer=useRef(null);
  const [busy,lock]=useState(false);
  const question=lineStep(moment);
  const progress=rows.at(-1)?.to ?? 0;
  const firstInChapter=chapters[level][1]===moment.step.id;
  useLayoutEffect(()=>{
    const engine=makePlayer(stage.current);
    player.current=engine;
    return ()=>engine.dispose();
  },[]);
  useLayoutEffect(()=>{
    player.current.set(rows);
    stage.current.closest('.overflow-y-auto')?.scrollTo(0,0);
  },[rows]);
  useLayoutEffect(()=>{player.current.pause(paused);},[paused]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useBackHandler(busy,()=>{},{keepLayout:true});

  function fly(id,button) {
    if(timer.current)return;
    const icon=button.querySelector('img');
    if(!icon.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      choose(id);
      return;
    }
    const a=icon.getBoundingClientRect(), b=stage.current.getBoundingClientRect();
    const x=b.left+b.width/2-a.left-a.width/2, y=b.top+b.height/2-a.top-a.height/2;
    button.style.zIndex='4';
    icon.animate([
      {transform:'scale(1)'},
      {transform:'translateY(-12px) scale(1.34)',offset:.24},
      {transform:'translate('+x*.54+'px,'+y*.75+'px) rotate(12deg) scale(1.08)',offset:.65},
      {transform:'translate('+x+'px,'+y+'px) scale(.28)',opacity:.15},
    ],{duration:570,easing:'ease-in-out',fill:'forwards'});
    lock(true);
    timer.current=setTimeout(()=>{
      timer.current=null;
      lock(false);
      choose(id);
    },570);
  }

  return <>
    <div className="strand-status">
      <strong>Узел {level+1} из {chapters.length}</strong>
      <div className="knot-progress" aria-hidden="true">
        {chapters.map(([key],i)=><i key={key} data-current={i===level}
          style={i<level || (i===level && result) ? {background:'#ffbf52'} : undefined}/>)}
      </div>
      <span><Star size={18} fill="#ffcf50"/>{stars}</span>
    </div>
    <div className="strand-head">
      <YarnGuide progress={progress} joy={!!result && !paused}/>
      <h2 aria-live="polite">{question.title}</h2>
      <div className="yarn-stage" data-hoop ref={stage} role="img" aria-label={'Сердечко вышито на '+Math.round(progress*100)+'%'}>
        <canvas aria-hidden="true"/><canvas aria-hidden="true"/>
      </div>
    </div>
    <KnotBoard key={level} threaded level={level} seed={seed} colors={colors} result={result} onSolved={onSolved}>
      {result && <OnThread key={moment.step.id} moment={moment} question={question} score={result}
        choose={choose} fly={fly} busy={busy} fresh={firstInChapter}/>}
    </KnotBoard>
    <div className="strand-links" inert={busy}>{children}</div>
  </>;
}
