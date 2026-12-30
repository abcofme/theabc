import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { threadGuide } from './threadGuide';

export function mountGuide(canvas, initial, ready) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const size = Math.round(85 * Math.min(window.devicePixelRatio || 1, 2.5));
  renderer.setSize(size, size, false);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.39, 1.25, 1.32, -1.32, .1, 12);
  camera.position.z = 5;
  const key = new DirectionalLight('#fff0d9', 2.24);
  key.position.set(-4, 6, 8);
  const rim = new DirectionalLight('#fff5da', 1.25);
  rim.position.set(1, 4, -3);
  const guide = threadGuide();
  scene.add(key, rim, new HemisphereLight('#fff8e9', '#acdefd', 1.88), guide.group);

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pose = initial, progress = initial.progress, joy = 0;
  let visible = false, loaded = false, frame = 0, last = 0, clock = 0;
  function paint(dt) {
    const still = motion.matches;
    clock += dt;
    const target = Number(pose.joy);
    joy += (target - joy) * (still ? 1 : 1 - Math.exp(-dt * (target ? 13 : 6)));
    progress += (pose.progress - progress) * (still ? 1 : 1 - Math.exp(-dt * 8));
    guide.animate(still ? 0 : clock, progress, joy);
    renderer.render(scene, camera);
    if (!loaded) {
      loaded = true;
      ready();
    }
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < 32) return;
    paint(Math.min(.08, (now - last) / 1000));
    last = now;
  }
  function resume() {
    cancelAnimationFrame(frame);
    if (!visible || document.hidden) return;
    last = performance.now();
    paint(0);
    if (!motion.matches) frame = requestAnimationFrame(tick);
  }
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    resume();
  });
  viewport.observe(canvas);
  document.addEventListener('visibilitychange', resume);
  motion.addEventListener('change', resume);
  return {
    update(next) {
      pose = next;
      if (motion.matches) resume();
    },
    dispose() {
      visible = false;
      cancelAnimationFrame(frame);
      viewport.disconnect();
      document.removeEventListener('visibilitychange', resume);
      motion.removeEventListener('change', resume);
      const assets = new Set();
      guide.group.traverse(node => {
        if (node.isMesh) assets.add(node.geometry).add(node.material);
      });
      for (const asset of assets) asset.dispose();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
    },
  };
}
