import { ChevronRight } from 'lucide-react';

export default function MomentSummary({ moment, edit, className }) {
  const {rows,answers}=moment;
  const row=key=>rows.find(r=>r.key===key)?.label;
  const then=Number(answers.then), now=Number(answers.now);
  const items=[
    ['event','Что случилось',row('event'),row('topic')+' · '+row('place')],
    ['thought','Первая мысль',row('thought'),row('evidence')],
    ['feel','Чувство',row('sense') || row('feel'),
      import.meta.env.BASE_URL === '/test/' ? null : then && Number.isFinite(now) ? 'Тогда '+then+'/5   →   сейчас '+now+'/5' : then ? 'Тогда '+then+'/5' : null],
    ['wish','Мне хотелось',row('wish')],
    ['action','Мой выбор',row('action')],
  ];
  return <div className={className}>
    {items.map(([id,title,label,note])=>{
      const content=<><span><small>{title}</small>{label}{note && <em>{note}</em>}</span>
        {edit && <ChevronRight size={16}/>}</>;
      return edit?<button type="button" key={id} onClick={()=>edit(rows.findIndex(r=>r.key===id))}>{content}</button>
        :<div key={id}>{content}</div>;
    })}
  </div>;
}
