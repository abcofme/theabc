import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import welcome from '../../assets/intro/diary-welcome.webp';
import curious from '../../assets/intro/diary-curious.webp';
import wink from '../../assets/intro/diary-wink.webp';
import joy from '../../assets/intro/diary-joy.webp';
import turn from '../../assets/intro/diary-turn.webp';
import welcomeMotion from '../../assets/intro/diary-welcome-motion.webp';
import curiousMotion from '../../assets/intro/diary-curious-motion.webp';
import winkMotion from '../../assets/intro/diary-wink-motion.webp';
import joyMotion from '../../assets/intro/diary-joy-motion.webp';
import turnMotion from '../../assets/intro/diary-turn-motion.webp';

// Приветствие зациклено. Остальные эпизоды возвращаются в ту же исходную позу.
const clips = {
  welcome: { still: welcome, motion: welcomeMotion },
  wink: { still: wink, motion: winkMotion, duration: 2000 },
  curious: { still: curious, motion: curiousMotion, duration: 3000 },
  joy: { still: joy, motion: joyMotion, duration: 3000 },
  turn: { still: turn, motion: turnMotion, duration: 4000 },
};
const reactions = ['wink', 'curious', 'joy', 'turn'];
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const readMotion = () => reduced.matches;
function listenMotion(update) {
  reduced.addEventListener('change', update);
  return () => reduced.removeEventListener('change', update);
}

function Pose({ name, animate, onFinish }) {
  const [status, setStatus] = useState('loading');
  const loaded = status === 'ready';
  const { still, motion, duration } = clips[name];
  useEffect(() => {
    if (!loaded || !duration) return;
    const timer = setTimeout(() => onFinish('welcome'), duration);
    return () => clearTimeout(timer);
  }, [loaded, duration, onFinish]);

  return <>
    {!loaded && <img src={animate && status === 'loading' ? welcome : still} draggable="false" alt="" />}
    {animate && <img src={motion} draggable="false" alt="" hidden={!loaded}
      onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />}
  </>;
}

export default function DiaryMascot({ initial, active, decorative = false, lively = false }) {
  const [pose, setPose] = useState(initial);
  const next = useRef(initial === 'wink' ? 1 : 0);
  const reduceMotion = useSyncExternalStore(listenMotion, readMotion);
  const animate = active && !reduceMotion;
  // В паузах между вопросами дневник иногда меняет выражение лица.
  // Во время диктовки и при выключенной анимации оставляем его в покое.
  const idle = useRef(0);
  useEffect(() => {
    if (!lively || !animate || pose !== 'welcome') return;
    const timer = setTimeout(() => {
      const poses = ['wink', 'curious', 'turn'];
      setPose(poses[idle.current++ % poses.length]);
    }, 8500);
    return () => clearTimeout(timer);
  }, [animate, lively, pose]);
  function react() {
    if (reactions[next.current] === pose) next.current = (next.current + 1) % reactions.length;
    setPose(reactions[next.current]);
    next.current = (next.current + 1) % reactions.length;
  }
  const image = <Pose key={pose + animate} name={pose} animate={animate} onFinish={setPose} />;
  if (decorative) return <span className="intro-book" aria-hidden="true">{image}</span>;
  return <button type="button" className="intro-book" aria-label="Изменить настроение дневника" onClick={react}>{image}</button>;
}
