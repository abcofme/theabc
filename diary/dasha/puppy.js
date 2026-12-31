const { sin, cos, PI: pi } = Math
const rad = pi / 180
const clamp = (x, low, high) => Math.min(high, Math.max(low, x))
export function animateDog(get, chirp) {
  const [dog, head, tail, left, right, earL, earR, eyeL, eyeR, legL, legR] = [
    'Pup',
    'Head',
    'Tail',
    'PawL',
    'PawR',
    'EarL',
    'EarR',
    'EyeL',
    'EyeR',
    'BackL',
    'BackR',
  ].map(get)
  let queue = [],
    move,
    start = 0,
    duration = 0,
    previous = [],
    sit = 0
  function play(list) {
    queue = [...list]
    move = null
    previous = []
    sit = 0
  }
  function update(t, burst, making) {
    if (move && t - start >= duration) {
      if (move === 'sit') sit = 1
      if (move === 'lie' || move === 'sleep') sit = 2
      previous = Array.isArray(move) && Array.isArray(queue[0]) ? move : []
      move = null
    }
    if (!move && queue.length) {
      move = queue.shift()
      sit = 0
      start = t
      duration = Array.isArray(move)
        ? clamp(move[0], 0.15, 2)
        : {
            jump: 0.83,
            dance: 3.3,
            bark: 0.94,
            spin: 1.28,
            flip: 1.21,
            sleep: 3.7,
            run: 2.5,
            fly: 3,
            roll: 1.7,
          }[move] || 1.76
      if (['glow', 'snow', 'hearts', 'rainbow', 'stars', 'kiss', 'vanish'].includes(move)) burst(move)
      chirp(move === 'bark' ? 'bark' : 'click')
    }
    const p = move ? clamp((t - start) / duration, 0, 1) : 0
    const a = sin(p * pi),
      b = p * pi * 2,
      f = sin(t * 3)
    let up = 0,
      x = 0,
      yaw = -0.18 + 0.09 * sin(t * 1.25),
      pitch = 0,
      roll = 0,
      tilt = -0.083 + 0.066 * sin(t * 1.8)
    let pawL = 0,
      pawR = 0,
      size = 1,
      blink = 1 - 0.94 * Math.max(0, cos(t * 2)) ** 95
    const down = move === 'sit' || move === 'sleep' || move === 'lie' ? Math.min(1, p * 4) : sit ? 1 : 0
    const lie = move === 'lie' || move === 'sleep' || sit === 2
    if (down) {
      pitch = -down * (lie ? 0.12 : 0.35)
      up = -down * (lie ? 0.48 : 0.24)
      pawL = pawR = down * (lie ? 1.18 : 0.35)
    }
    if (Array.isArray(move)) {
      const at = (i, min, max) => clamp((previous[i] || 0) * (1 - p) + move[i] * p, min, max)
      x = at(1, -1, 1)
      up = at(2, 0, 1.5)
      ;[yaw, pitch, roll, tilt, pawL, pawR] = move.slice(3).map((_, i) => at(i + 3, -360, 360) * rad)
    } else
      switch (move) {
        case 'sleep':
          blink = 0.065
          tilt = 0.34
          break
        case 'nod':
          tilt = 0
          break
        case 'shake':
          yaw += 0.63 * a * sin(3 * b)
          break
        case 'jump':
          up = 0.93 * a
          pitch = -0.3 * sin(b)
          pawL = pawR = a
          break
        case 'paw':
        case 'wave':
          pawL = a * (1.71 + 0.28 * sin(b * 4))
          tilt = 0.22 * a
          break
        case 'dance':
          x = 0.59 * sin(b * 3)
          roll = 0.28 * sin(b * 3)
          up = 0.45 * Math.abs(sin(b * 4))
          pawL = 0.81 * a * (1 + sin(3 * b))
          pawR = 1.5 * a - pawL
          break
        case 'spin':
          yaw += b
          break
        case 'flip':
          pitch = -b
          up = 0.55 * a + 1.6 * (1 - cos(b))
          break
        case 'roll':
          roll = b
          up = 0.14 * a + 1.6 * (1 - cos(b))
          x = 1.6 * sin(b)
          break
        case 'bow':
          pitch = 0.45 * a
          up = -0.17 * a
          break
        case 'run':
        case 'left':
        case 'right':
          x = move === 'run' ? 1.03 * sin(b) : a * (move === 'left' ? -1 : 1)
          yaw += (move === 'run' ? 1.21 * cos(b) : x) * a
          pawL = sin(b * 5) * a * 0.9
          pawR = -pawL
          up = 0.23 * Math.abs(pawL)
          break
        case 'fly':
          up = 1.19 * a
          roll = 0.28 * sin(b)
          pawL = pawR = a * 0.9
          break
        case 'tiny':
          size -= 0.56 * a
          break
        case 'big':
          size += 0.23 * a
          break
        case 'vanish':
          size = Math.max(0.001, 1 - a * 2)
          break
        case 'kiss':
        case 'bark':
          pitch = -0.25 * Math.abs(sin(2 * b))
          up = 0.14 * Math.abs(sin(2 * b))
          break
        default:
          break
      }
    if (making) {
      yaw = 0.61 + 0.11 * sin(t * 2)
      tilt = 0.12 * sin(t * 3)
      pitch = -0.07 + 0.09 * cos(t * 2.8)
      pawL = 1.04 + 0.62 * f
      pawR = 1.04 - 0.62 * f
      up = 0.065 * (1 + sin(t * 5.6))
    }
    dog.position.set(x, up, 0)
    dog.rotation.set(pitch, yaw, roll)
    dog.scale.setScalar(size)
    head.position.y = 1.47 + 0.028 * f
    head.rotation.set(
      move === 'nod' ? 0.45 * sin(2 * b) : -0.035 + 0.025 * f - pitch * 0.35,
      0.05 * sin(t * 0.71),
      tilt,
    )
    tail.rotation.z = 0.27 * sin(t * 6)
    earL.rotation.z = 0.06 * f + 0.29 * Math.max(up, 0)
    earR.rotation.z = -earL.rotation.z
    left.rotation.x = -pawL
    right.rotation.x = -pawR
    legL.rotation.x = making ? 0 : down * 1.14 + pawL * 0.5
    legR.rotation.x = making ? 0 : down * 1.14 + pawR * 0.5
    eyeL.scale.y = eyeR.scale.y = blink
    return up
  }
  return { play, update }
}
