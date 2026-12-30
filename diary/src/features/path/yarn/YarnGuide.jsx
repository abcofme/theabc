import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import play from '../../../assets/yarn/play.webp';

export default function YarnGuide({ joy = false, progress = 0 }) {
  const canvas = useRef(null);
  const scene = useRef(null);
  const pose = useRef(null);
  const [live, setLive] = useState(false);

  useLayoutEffect(() => {
    pose.current = { joy, progress };
    scene.current?.update(pose.current);
  }, [joy, progress]);

  useEffect(() => {
    if (!window.WebGL2RenderingContext || !window.IntersectionObserver) return;
    const node = canvas.current;
    let active = true;
    function clear() {
      active = false;
      node.removeEventListener('webglcontextlost', lost);
      scene.current?.dispose();
      scene.current = null;
    }
    function lost() {
      if (!active) return;
      clear();
      setLive(false);
    }
    node.addEventListener('webglcontextlost', lost);
    import('./guideScene').then(({ mountGuide }) => {
      if (active) scene.current = mountGuide(node, pose.current, () => setLive(true));
    }).catch(lost);
    return clear;
  }, []);

  return <span className="strand-guide" aria-hidden="true"
    style={{ background: live ? 'none' : `url(${play}) center / contain no-repeat` }}>
    <canvas ref={canvas} style={{ display: 'block', width: '100%', height: '100%', visibility: live ? 'visible' : 'hidden' }}/>
  </span>;
}
