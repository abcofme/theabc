import { useLayoutEffect, useRef, useState } from 'react';
import { SIZE } from './blocks';
import Words from './NightWords';
import './line-choices.css';

// Привязка к центру ряда или столбца. Две соседние клетки дают место
// для одной подписи и крупную область касания даже на маленьком экране.
export default function LineChoices({ pending, question, art, choose }) {
  const [writing,write]=useState(false);
  const own=useRef(null);
  const band=useRef(null);
  const row=pending.axis==='row';
  const position=(pending.index+.5)*100/SIZE+'%';
  const options=question.choices.map(([label],i)=>({label,choice:i}));
  // У начатой в «Парах» истории иногда четыре готовых фразы.
  const extra=options.length===4 && !question.grouping;
  if(!extra && !question.grouping)options.push({label:'Своё',choice:-1});
  useLayoutEffect(()=>{
    band.current?.focus({preventScroll:true});
  },[]);
  const custom=()=>write(true);
  return <>
    <div className="line-plane">
      <div className="line-band" ref={band} tabIndex={-1} role="group" aria-label={question.title}
        data-axis={pending.axis} data-index={pending.index} style={{'--at':position}}>
        {options.map(({label,choice},i)=><button type="button" className="line-option"
          ref={choice===-1 ? own : undefined}
          key={i} style={{'--order':i}} data-long={label.length>8||undefined}
          onClick={choice===-1 ? custom : e=>choose(choice,'',e.currentTarget)}>
          <img alt="" src={art.at(choice)} draggable="false"/>
          <span>{label}</span>
        </button>)}
      </div>
    </div>
    <div className="line-call" role="status">
      <b>{question.grouping ? 'Выбери группу для записи' : row?'Выбери ответ в ряду':'Выбери ответ в столбце'}</b>
      {extra && <button type="button" ref={own} onClick={custom}>Своими словами</button>}
      {pending.lines>1 && !extra && <span>Комбо ×{pending.lines}</span>}
    </div>
    {writing && <Words title={question.title} initial="" close={()=>write(false)}
      accept={value=>choose(-1,value,own.current)}/>}
  </>;
}
