import { useEffect, useRef, useState } from 'react';

// The first frame doubles as the still illustration for devices without WebGL2.
export default function DayStage({ response }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const [ready,setReady] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    const { signal } = controller;
    const node = canvas.current;
    function lost() {
      controller.abort();
      scene.current = null;
      setReady(false);
    }
    node.addEventListener('webglcontextlost', lost, {signal});
    import('./dayScene').then(async ({playDay})=>{
      if (signal.aborted) return;
      const game = await playDay(node, signal, ()=>setReady(true));
      if (!signal.aborted) scene.current = game;
    }).catch(lost);
    return ()=>{
      controller.abort();
      scene.current = null;
    };
  },[]);
  useEffect(()=>{
    if (response) scene.current?.cheer();
  },[response]);
  function follow(e) {
    const box=e.currentTarget.getBoundingClientRect();
    scene.current?.turn(2*(e.clientX-box.left)/box.width-1);
  }
  const center=()=>scene.current?.turn(0);
  return <button type="button" className="day-stage" disabled={!ready} aria-label="Развеселить Дневничка"
    onPointerMove={follow} onPointerLeave={center} onPointerCancel={center} onClick={()=>scene.current?.cheer()}>
    <canvas ref={canvas} aria-hidden="true" width="640" height="400" style={{opacity:ready ? 1 : 0}}/>
  </button>;
}
