import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { arrange, modelData } from './collection.js'

const loader = new GLTFLoader()
const { clamp, lerp } = T.MathUtils
const clock = () => performance.now() / 1000

async function unpack(data) {
  const { scene } = await loader.parseAsync(data, '')
  const bounds = new T.Box3().setFromObject(scene)
  const size = bounds.getSize(new T.Vector3())
  const scale = 1 / Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(scale)) throw new Error('Empty model')
  const box = new T.Group()
  box.add(scene)
  scene.position.sub(bounds.getCenter(new T.Vector3()))
  box.scale.setScalar(scale)
  const model = new T.Group()
  model.add(box)
  model.userData.height = size.y * scale
  return model
}

export function disposeToy(model) {
  model.removeFromParent()
  model.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
}

export async function loadToy(item) {
  return unpack(await modelData(item))
}

// Render the model in a separate studio. The mirror, video and room never
// enter this scene, even when a new order arrives while trying on jewellery.
export async function thumbnail(renderer, environment, data) {
  const model = await unpack(data)
  const studio = new T.Scene()
  const camera = new T.OrthographicCamera(-0.65, 0.65, 0.65, -0.65, 0.1, 10)
  camera.position.set(1, 0.95, 4)
  camera.lookAt(0, 0, 0)
  const key = new T.DirectionalLight(0xfff0db, 1.9)
  key.position.set(-2, 4, 3)
  studio.environment = environment
  studio.environmentIntensity = 0.62
  studio.add(key, new T.HemisphereLight(0xfffafa, 0xffbbdd, 0.66), model)
  const side = 192
  const target = new T.WebGLRenderTarget(side, side, { colorSpace: T.SRGBColorSpace, samples: 4 })
  const previous = renderer.getRenderTarget()
  const pixels = new Uint8Array(side * side * 4)
  try {
    renderer.setRenderTarget(target)
    renderer.render(studio, camera)
    renderer.readRenderTargetPixels(target, 0, 0, side, side, pixels)
  } finally {
    renderer.setRenderTarget(previous)
    target.dispose()
    disposeToy(model)
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(side, side)
  const row = side * 4
  for (let i = 0; i < side; i++) img.data.set(pixels.subarray(i * row, (i + 1) * row), (side - i - 1) * row)
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL('image/webp', 0.88)
}

// Store positions as fractions of the usable rug, so rotations and changes
// in aspect ratio don't strand toys outside the visible part of the room.
export function newPosition(occupied) {
  const slots = [
    [0.3, 0.72],
    [0.78, 0.6],
    [0.09, 0.1],
    [0.98, 0.08],
    [0.53, 0.06],
  ]
  const distance = (x, y) => Math.min(...occupied.map((p) => Math.hypot(p.x - x, 0.4 * (p.y - y))))
  let location = slots.find(([x, y]) => distance(x, y) > 0.23)
  if (!location) {
    let best = -1
    for (let i = 0; i < 13; i++)
      for (let j = 0; j < 5; j++) {
        const d = distance(i / 12, j / 4)
        if (d > best) {
          location = [i / 12, j / 4]
          best = d
        }
      }
  }
  return { x: location[0], y: location[1], size: 1, angle: 0 }
}

export function makeToyRoom(scene, camera, shadow, chirp, burst, notify, choose) {
  const group = new T.Group()
  scene.add(group)
  const selection = new T.Mesh(
    new T.RingGeometry(0.54, 0.59, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffdd66,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  group.add(selection)
  const placed = new Map()
  const ray = new T.Raycaster()
  let selected, drag, fetching, area

  function save(entry) {
    if (!arrange(entry.item, entry.pos))
      notify('Места мало. Эта расстановка останется до закрытия страницы.', 5200)
  }

  async function place(item, restore = false) {
    if (!placed.has(item.id)) {
      const model = await loadToy(item)
      if (placed.has(item.id)) disposeToy(model)
      else {
        const shade = shadow(group, 0, 0.005, 0, 1.85, 1.52, 0.88)
        const pos = item.position || newPosition([...placed.values()].map((v) => v.pos))
        const node = new T.Group()
        node.add(model)
        group.add(node)
        const entry = { item, node, model, shade, pos, angle: pos.angle }
        placed.set(item.id, entry)
        node.userData.entry = entry
        if (!restore) save(entry)
      }
    }
    if (!restore) {
      selected = placed.get(item.id)
      jump()
    }
  }

  function surface() {
    const pos = selected.pos
    pos.desk = !pos.desk
    if (pos.desk && pos.u === undefined) {
      const onTable = [...placed.values()].filter((e) => e !== selected && e.pos.desk)
      pos.u = [0, -1, 1].find((x) => onTable.every((e) => Math.abs(e.pos.u - x) > 0.66)) ?? 0
    }
    save(selected)
    jump()
    choose()
  }

  function store() {
    if (!selected) return
    const { item, node, shade } = selected
    placed.delete(item.id)
    disposeToy(node)
    disposeToy(shade)
    if (!arrange(item, null)) notify('Не удалось запомнить, куда убрали игрушку')
    selected = fetching = null
  }

  function resize(factor) {
    selected.pos.size = clamp(selected.pos.size * factor, 0.48, 1.56)
    save(selected)
  }
  function turn() {
    selected.pos.angle += Math.PI / 4
    save(selected)
  }
  function jump() {
    if (!selected) return
    selected.hop = clock()
    chirp()
  }
  function withDog() {
    if (!selected) return
    fetching = { start: clock(), entry: selected }
  }
  function leave() {
    if (drag) save(drag.entry)
    drag = fetching = selected = null
  }

  // The orthographic room has a horizontal floor. Project the requested
  // screen-space foot position onto it and keep the model's bottom at y=0.
  function update({ visible, editing, t, dt, view, width, dog, dogShade, table, controlsTop }) {
    group.visible = visible
    if (!visible) return
    const [cx, cy, cz, h, angle] = view
    const bottom = Math.min(0.85, controlsTop - 0.034, 1 - (innerHeight < 540 ? 71 : 118) / innerHeight)
    const top = Math.min(innerWidth < 0.89 * innerHeight ? 0.652 : 0.687, bottom - 0.092)
    const padding = Math.min(0.17, (0.092 * h) / width)
    const deskX = table.position.x
    const deskZ = table.position.z + 0.62 * table.scale.z
    const deskHeight = table.scale.y * 2.59
    const deskY = 0.5 + ((cy - deskHeight) * Math.cos(angle) + (deskZ - cz) * Math.sin(angle)) / h
    area = {
      top,
      bottom,
      padding,
      deskY,
      deskX: 0.5 + (deskX - cx) / width,
      deskWidth: (0.84 * table.scale.x) / width,
    }
    selection.visible = false
    for (const entry of placed.values()) {
      const { pos, node, model, shade } = entry
      const x = lerp(padding, 1 - padding, pos.x)
      const y = lerp(top, bottom, pos.y)
      const scale = pos.desk
        ? Math.min(1.14, pos.size * 0.81) * table.scale.x
        : Math.min(h * 0.185, width * 0.254) * pos.size * (0.8 + 0.28 * pos.y)
      const groundX = pos.desk ? deskX + 0.84 * table.scale.x * pos.u : cx + (x - 0.5) * width
      const groundY = pos.desk ? deskHeight : 0
      const groundZ = pos.desk ? deskZ : cz + ((y - 0.5) * h - cy * Math.cos(angle)) / Math.sin(angle)
      node.position.set(groundX, groundY, groundZ)
      shade.position.set(groundX, groundY + 0.005, groundZ)
      node.scale.setScalar(scale)
      shade.scale.setScalar(scale)
      const p = clamp((t - (entry.hop ?? -1)) / 0.78, 0, 1)
      const bounce =
        p < 0.72 ? (4 * p * (0.72 - p)) / 0.72 ** 2 : (0.2 * 4 * (p - 0.72) * (1 - p)) / 0.28 ** 2
      const lift = drag?.entry === entry && drag.moved ? 0.11 : bounce * 0.7
      shade.material.opacity = 0.88 - lift * 0.77
      model.position.y = model.userData.height / 2 + lift
      model.rotation.z = 0.15 * Math.sin(2 * Math.PI * p)
      entry.angle = lerp(entry.angle, pos.angle, 1 - Math.exp(-11 * dt))
      model.rotation.y = entry.angle + 2 * Math.PI * p
      if (editing && entry === selected) {
        selection.visible = true
        selection.position.set(groundX, groundY + 0.014, groundZ)
        selection.scale.setScalar(scale * (1 + 0.033 * Math.sin(t * 5)))
      }
    }
    if (fetching) {
      const p = clamp((t - fetching.start) / 2.6, 0, 1)
      const q = Math.min(1, p / 0.42, (1 - p) / 0.42)
      const weight = q * q * (3 - 2 * q)
      const target = fetching.entry.node
      const side = target.position.x > 0 ? -1 : 1
      dog.position.x = lerp(dog.position.x, target.position.x + side * 1.52 * dog.scale.x, weight)
      dog.position.z = lerp(
        dog.position.z,
        target.position.z + (fetching.entry.pos.desk ? 2 : -1.42) * dog.scale.x,
        weight,
      )
      dog.rotation.y = lerp(dog.rotation.y, -side * 0.75, weight)
      dog.rotation.x = weight * 0.32
      dogShade.position.x = dog.position.x
      dogShade.position.z = dog.position.z
      dog.position.y += Math.abs(Math.sin(p * Math.PI * 8)) * 0.21
      if (p >= 0.42 && !fetching.touched) {
        fetching.touched = true
        fetching.entry.hop = t
        chirp('bark')
        burst('hearts')
      }
      if (p === 1) fetching = null
    }
  }

  function hit(e) {
    if (!group.visible || !placed.size) return
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera)
    for (const result of ray.intersectObjects([...placed.values()].map((obj) => obj.node))) {
      let obj = result.object
      while (obj && !obj.userData.entry) obj = obj.parent
      if (obj) return obj.userData.entry
    }
  }
  function start(e) {
    if (!area) return false
    const entry = hit(e)
    if (!entry) return false
    selected = entry
    fetching = null
    choose()
    const { x, y, u, desk } = entry.pos
    drag = {
      entry,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      baseX: desk ? area.deskX + area.deskWidth * u : lerp(area.padding, 1 - area.padding, x),
      baseY: desk ? area.deskY : lerp(area.top, area.bottom, y),
    }
    return true
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return false
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) > 4) drag.moved = true
    if (drag.moved) {
      reposition(drag.entry, drag.baseX + dx / innerWidth, drag.baseY + dy / innerHeight)
    }
    return true
  }
  function reposition({ pos }, x, y) {
    const desk = y < area.deskY + 0.072 && Math.abs(x - area.deskX) < Math.max(0.15, area.deskWidth * 1.9)
    if (desk) pos.u = clamp((x - area.deskX) / area.deskWidth, -1, 1)
    else {
      pos.x = clamp((x - area.padding) / (1 - 2 * area.padding), 0, 1)
      pos.y = clamp((y - area.top) / (area.bottom - area.top), 0, 1)
    }
    if (!!pos.desk !== desk) {
      pos.desk = desk
      choose()
    }
  }
  function tapFloor(e) {
    if (!selected || !area || e.clientY / innerHeight < area.top - 0.015) return
    reposition(selected, e.clientX / innerWidth, e.clientY / innerHeight)
    save(selected)
    jump()
  }
  function end(e) {
    if (!drag || drag.id !== e.pointerId) return false
    if (e.type === 'pointerup') move(e)
    if (drag.moved) save(drag.entry)
    else if (e.type === 'pointerup') jump()
    drag = null
    return true
  }

  window.addEventListener('pagehide', () => {
    if (drag) save(drag.entry)
  })
  return {
    place,
    store,
    surface,
    resize,
    turn,
    withDog,
    tapFloor,
    leave,
    update,
    hit,
    start,
    move,
    end,
    get count() {
      return placed.size
    },
    get current() {
      return selected?.item
    },
  }
}
