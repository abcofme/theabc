// Orthographic playfield in world units. Input, accessible buttons and 3D share these coordinates.
export const WIDTH = 10;
export const HEIGHT = 11.6;
export const home = { x: 5, y: 9.89 };
export const lerp = (a,b,t) => a+(b-a)*t;
const clamp = t => Math.max(0, Math.min(1,t));
export const ease = t => clamp(t)**2*(3-2*clamp(t));

export function leaves(time, free) {
  return [0,1,2].map(i => {
    const t = time * (free ? 1.65 : 1) + i*2.7;
    return {
      x: 1.84+i*3.16 + Math.sin(t)*(free ? 0.30 : 0.082),
      y: (i === 1 ? 4.26 : 5.84) + Math.cos(t)*(free ? 0.55 : 0.115),
      radius: free ? 1.15 : 1.47,
      id: i,
    };
  });
}

export function firefly(time) {
  const x = Math.sin(time*0.97-1.08);
  return { x:5+x*3.99, y:6.42 + Math.abs(x)*2.03 + Math.sin(time*2.5)*0.22 };
}

// The golden leaf is exclusive to free play. A reflective choice is always worth one.
export function jumpPoints(chosen, golden, streak) {
  const hit = chosen === golden;
  const next = hit ? streak+1 : 0;
  return { points: hit ? 2 + Math.min(next, 5) : 1, streak:next };
}

export function hitLeaf(point, pads) {
  let nearest = -1;
  let best = 1;
  pads.forEach((pad,i) => {
    const d = ((pad.x-point.x)/1.57)**2 + ((pad.y-point.y)/1.36)**2;
    if (d < best) {
      nearest = i;
      best = d;
    }
  });
  return nearest;
}

export function trajectory(elapsed, landing) {
  const wind = clamp(elapsed / 0.115);
  const t = clamp((elapsed-0.115) / 0.49);
  const pan = ease((elapsed-0.61)/0.42);
  const squash = Math.sin(Math.PI*wind) + 0.82*Math.sin(Math.PI*clamp((elapsed-0.605)/0.23));
  const air = 4*t*(1-t);
  const x = lerp(home.x,landing.x,t);
  const y = lerp(home.y,landing.y,t);
  return { air, squash, pan, t, frog: { x: lerp(x,home.x,pan), y: lerp(y,home.y,pan), height:air*2.44 } };
}
