import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const gold = 0xffbf50,
  rose = 0xf14689,
  pink = 0xffa4be,
  ivory = 0xfff0e2,
  mint = 0x5eeede,
  violet = 0x9952ef
const gem = 0xf5276f
const goldMat = new T.MeshStandardMaterial({ color: gold, metalness: 0.68, roughness: 0.21 })
const pi = Math.PI
function part(group, geo, color, x, y, z) {
  const mat = color === gold ? goldMat : new T.MeshStandardMaterial({ color, roughness: 0.29 })
  const obj = new T.Mesh(geo, mat)
  obj.position.set(x, y, z)
  obj.castShadow = true
  obj.receiveShadow = true
  group.add(obj)
  return obj
}
const box = (g, c, x, y, z, w, h, d, r = 0.028) => part(g, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
const circle = (g, c, x, y, z, r, h = 0.093) =>
  part(g, new T.CylinderGeometry(r, r, h, 40).rotateX(pi / 2), c, x, y, z)
const bead = (g, c, x, y, z, r) => part(g, new T.SphereGeometry(r, 16, 10), c, x, y, z)
const ring = (g, c, x, y, z, r, a = 0.023) => part(g, new T.TorusGeometry(r, a, 10, 40), c, x, y, z)
function star(g, x, y, z, r, c) {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (pi * i) / 5
    const radius = i % 2 ? r * 0.48 : r
    shape[i ? 'lineTo' : 'moveTo'](radius * Math.sin(a), radius * Math.cos(a))
  }
  shape.closePath()
  return part(
    g,
    new T.ExtrudeGeometry(shape, { depth: 0.021, bevelSize: 0.009, bevelThickness: 0.009, bevelSegments: 2 }),
    c,
    x,
    y,
    z,
  )
}
const items = [
  { name: 'Помада', color: '#f92165', r: 0.034 },
  { name: 'Румяна', color: '#ff688d', r: 0.098 },
  { name: 'Блёстки', color: '#ffe68a', stamp: '✦', effect: 'stars' },
  { name: 'Тени', color: '#a255f7', r: 0.053 },
  { name: 'Сияние', color: '#fb3f83', stamp: '♥', effect: 'hearts' },
  { name: 'Карандаш', color: '#3c9ce4', r: 0.021 },
  { name: 'Корона', effect: 'rainbow', label: '♛', y: 0.83, s: 1.75 },
  { name: 'Серьги', label: '◈', y: -0.22, s: 1.4 },
  { name: 'Звезда', label: '★', effect: 'stars', y: 0.51, s: 1.08 },
  { name: 'Бусы', label: '●', y: -0.92, s: 2.28 },
  { name: 'Кулон', label: '♦', effect: 'snow', y: -0.94, s: 1.4 },
  { name: 'Бантик', label: '✿', y: 0.77, s: 1.45 },
]
function itemModel(i) {
  const g = new T.Group()
  const jewel = (x, y, c, r = 0.077) => {
    circle(g, gold, x, y, 0.084, r + 0.02, 0.047)
    part(g, new T.IcosahedronGeometry(r, 0), c, x, y, 0.116)
  }
  if (i === 0 || i === 5) {
    box(g, i === 0 ? rose : mint, 0, -0.116, 0, 0.197, 0.305, 0.162)
    box(g, gold, 0, 0.044, 0.002, 0.18, 0.113, 0.156)
    box(g, i === 0 ? gem : 0x4099ff, 0, 0.175, 0, 0.128, 0.187, 0.113, 0.048)
    box(g, gold, 0, -0.216, 0, 0.2, 0.028, 0.169)
    g.rotation.z = -0.42
    if (i === 5) g.scale.x = 0.62
  }
  if (i === 1 || i === 3) {
    circle(g, gold, 0, 0, 0, 0.252)
    circle(g, i === 1 ? pink : violet, 0, 0, 0.052, 0.219)
    if (i === 1) {
      circle(g, 0xff8081, 0, 0, 0.067, 0.182)
      star(g, 0, 0, 0.122, 0.073, ivory)
    } else {
      for (let j = 0; j < 4; j++)
        circle(
          g,
          [rose, mint, 0xffd966, 0xaf85ff][j],
          0.09 * (j % 2 ? 1 : -1),
          j < 2 ? 0.09 : -0.09,
          0.111,
          0.077,
          0.037,
        )
    }
  }
  if (i === 2 || i === 4) {
    box(g, gold, 0, 0.159, 0, 0.172, 0.158, 0.147)
    bead(g, i === 2 ? violet : pink, 0, -0.079, 0, 0.202).scale.z = 0.57
    box(g, ivory, 0, 0.226, 0, 0.184, 0.044, 0.152)
    star(g, 0, -0.07, 0.116, 0.097, i === 2 ? gold : rose)
  }
  if (i === 6) {
    box(g, gold, 0, -0.112, 0, 0.549, 0.087, 0.08)
    for (const side of [-1, 0, 1]) {
      const x = side * 0.178
      part(g, new T.ConeGeometry(0.134, side ? 0.22 : 0.36, 5), gold, x, side ? 0 : 0.059, 0.011).rotation.z =
        side * -0.24
      bead(g, gold, x * 1.155, side ? 0.115 : 0.224, 0.01, 0.044)
      jewel(x, -0.063, side ? mint : gem, side ? 0.047 : 0.079)
    }
  }
  if (i === 7) {
    for (const sign of [-1, 1]) {
      const x = sign * 0.125
      bead(g, ivory, x, 0.159, 0.05, 0.06)
      ring(g, gold, x, -0.036, 0, 0.136)
      jewel(x, -0.12, mint, 0.069)
    }
  }
  if (i === 8) {
    star(g, 0, 0, 0, 0.261, gold)
    star(g, 0, 0, 0.042, 0.192, violet)
    jewel(0, 0, ivory, 0.062)
  }
  if (i === 9 || i === 10) {
    for (let n = 0; n < 17; n++) {
      const a = pi * (0.11 + (1.78 * n) / 16)
      bead(g, i === 9 ? ivory : gold, 0.234 * Math.sin(a), 0.219 * Math.cos(a), 0, i === 9 ? 0.046 : 0.026)
    }
    jewel(0, -0.187, i === 9 ? rose : 0x5296ff, 0.095)
  }
  if (i === 11) {
    for (const j of [-1, 1]) {
      bead(g, rose, 0.134 * j, 0.02, 0, 0.135).scale.y = 0.84
      box(g, pink, 0.098 * j, -0.116, 0, 0.098, 0.201, 0.06).rotation.z = 0.48 * j
    }
    jewel(0, 0, gem)
  }
  return g
}

export function fillDrawers(drawers) {
  return drawers.map((drawer, j) => {
    const base = new T.Group()
    base.name = 'Tray'
    drawer.add(base)
    base.position.set(0, -0.123, 0.042)
    base.rotation.x = -pi / 2
    box(base, j ? 0x774894 : rose, 0, 0, 0, 2.214, 1.56, 0.124, 0.06)
    box(base, j ? 0x9c69b6 : pink, 0, 0, 0.047, 2.058, 1.41, 0.09)
    if (!j) {
      // Soft rim and two rows of zipper teeth around the removable case.
      for (let side of [-1, 1]) {
        box(base, rose, side * 1.038, 0, 0.078, 0.115, 1.43, 0.123)
        box(base, gold, 0, side * 0.7, 0.088, 2.11, 0.061, 0.084)
        const teeth = new T.InstancedMesh(new T.BoxGeometry(0.035, 0.059, 0.02), goldMat, 31)
        for (let i = 0; i < 31; i++)
          teeth.setMatrixAt(i, new T.Matrix4().makeTranslation((i - 15) * 0.065, side * 0.674, 0.133))
        base.add(teeth)
      }
      ring(base, gold, 1.04, 0.496, 0.192, 0.082)
    } else {
      for (const x of [-0.35, 0.35]) box(base, gold, x, 0, 0.099, 0.021, 1.42, 0.077)
      box(base, gold, 0, 0, 0.099, 2.08, 0.023, 0.077)
    }
    return items.slice(j * 6, j * 6 + 6).map((item, k) => {
      const model = itemModel(j * 6 + k)
      model.position.set(((k % 3) - 1) * 0.674, k < 3 ? 0.322 : -0.325, 0.168)
      model.userData.item = item
      base.add(model)
      return item
    })
  })
}

export function outfit(mirror) {
  const panel = document.createElement('canvas')
  panel.width = panel.height = 1024
  const ctx = panel.getContext('2d')
  const map = new T.CanvasTexture(panel)
  map.colorSpace = T.SRGBColorSpace
  const overlay = new T.Mesh(
    new T.CircleGeometry(1.38, 80),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  overlay.position.z = 0.17
  mirror.add(overlay)
  const worn = new Map()
  let brush, last
  function select(item) {
    brush = item
    const i = items.indexOf(item)
    if (i < 6) return
    if (!worn.has(item)) {
      const model = itemModel(i)
      model.scale.multiplyScalar(item.s)
      model.position.set(i === 11 ? 0.59 : 0, item.y, 0.227)
      if (i === 7)
        model.children.forEach((o) => {
          o.position.x += Math.sign(o.position.x) * 0.46
        })
      mirror.add(model)
      worn.set(item, model)
    }
  }
  function apply(uv, start) {
    if (!brush || !uv) {
      last = null
      return
    }
    const { x, y } = uv
    if (worn.has(brush)) {
      const o = worn.get(brush)
      o.position.x = (x - 0.5) * 2.12
      o.position.y = (y - 0.5) * 2.19
      return
    }
    const px = x * 1024,
      py = (1 - y) * 1024
    ctx.fillStyle = ctx.strokeStyle = brush.color
    if (brush.stamp) {
      if (!start) return
      ctx.font = '74px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(brush.stamp, px, py)
    } else {
      if (start || !last) last = [px, py]
      ctx.globalAlpha = brush.r > 0.05 ? 0.16 : 0.8
      ctx.lineWidth = brush.r * 1024
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(...last)
      ctx.lineTo(px + 0.1, py + 0.1)
      ctx.stroke()
      ctx.globalAlpha = 1
      last = [px, py]
    }
    map.needsUpdate = true
  }
  function clear() {
    worn.forEach((o) => {
      o.removeFromParent()
      o.traverse((child) => {
        if (child.isMesh) {
          child.geometry.dispose()
          if (child.material !== goldMat) child.material.dispose()
        }
      })
    })
    worn.clear()
    ctx.clearRect(0, 0, 1024, 1024)
    map.needsUpdate = true
    brush = null
  }
  return { select, apply, clear }
}
