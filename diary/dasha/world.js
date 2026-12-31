import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { outfit, fillDrawers } from './wardrobe.js'
import { animateDog } from './puppy.js'
import { makeToyRoom, thumbnail, loadToy, disposeToy } from './toy-room.js'
import { makeParcel, assemble } from './workshop.js'

const pi = Math.PI
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const loader = new GLTFLoader()
const lerp = T.MathUtils.lerp

function artwork(w, h, paint) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d'), w, h)
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function star(c, x, y, size, color = '#fffbec') {
  c.save()
  c.translate(x, y)
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0, -size)
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(0, 0, size, 0)
    c.rotate(pi / 2)
  }
  c.fill()
  c.restore()
}

function glass(c, w, h) {
  const sheen = c.createLinearGradient(130, 0, 500, h)
  ;['#827cdb', '#a5d6ff', '#deedff', '#b0c1ff', '#ebbcff'].forEach((col, i) => sheen.addColorStop(i / 4, col))
  c.fillStyle = sheen
  c.fillRect(0, 0, w, h)
  c.save()
  c.rotate(0.57)
  c.fillStyle = '#ffffff42'
  for (const [x, width] of [
    [225, 124],
    [372, 28],
    [796, 65],
    [874, 15],
  ])
    c.fillRect(x, -w, width, h * 2)
  c.restore()
  const rim = c.createRadialGradient(512, 512, 370, 512, 512, 512)
  rim.addColorStop(0, '#40328100')
  rim.addColorStop(1, '#553e895f')
  c.fillStyle = rim
  c.fillRect(0, 0, w, h)
  c.shadowColor = 'white'
  c.shadowBlur = 28
  for (const [x, y, r] of [
    [246, 341, 56],
    [214, 405, 21],
    [340, 219, 24],
    [766, 594, 63],
    [813, 519, 21],
    [711, 770, 30],
    [577, 150, 29],
    [484, 893, 15],
  ])
    star(c, x, y, r)
}
function plaque(c) {
  c.textAlign = 'center'
  c.fillStyle = '#933961'
  c.font = 'bold 104px "Marck Script"'
  c.fillText('Для Даши, Лены,', 470, 151, 908)
  c.fillText('Маши, Римы, Гали', 470, 286, 914)
}

export async function makeWorld(canvas, click, chirp, notify, choosePlaced) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  const [{ scene: root }] = await Promise.all([
    loader.loadAsync('/toys.glb'),
    document.fonts.load('28px "Marck Script"', 'Даша'),
  ])
  scene.add(root)
  const env = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  scene.environmentIntensity = 0.46
  pmrem.dispose()
  env.dispose()
  const light = (color, power, x, y, z) => {
    const l = new T.DirectionalLight(color, power)
    l.position.set(x, y, z)
    scene.add(l)
    return l
  }
  const key = light(0xffeddb, 1.77, -4, 8, 6)
  light(0xffc4e8, 1.19, 6, 3, -4)
  light(0xbdd9ff, 1.1, -6, 4, -3)
  scene.add(new T.HemisphereLight(0xffeeff, 0xd18ab9, 0.37))
  renderer.shadowMap.enabled = innerWidth > 550
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.2, far: 23 })
  key.shadow.normalBias = 0.015
  key.shadow.bias = -0.0003
  key.shadow.intensity = 0.55
  const get = (name) => root.getObjectByName(name)
  const table = get('Vanity'),
    dog = get('Pup'),
    mirror = get('Mirror')
  const drawers = [get('Beauty'), get('Jewels')]
  const lights = new Set()
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    const m = o.material
    if (lights.has(m)) return
    lights.add(m)
    if (['led', 'light', 'aqua', 'gem', 'blush'].includes(m.name)) {
      m.emissive.copy(m.color)
      m.emissiveIntensity = { light: 1.55, led: 0.93, aqua: 0.7, gem: 0.2, blush: 0.23 }[m.name]
    }
    if (['dark', 'ink'].includes(m.name)) {
      m.roughness = 0.32
      m.envMapIntensity = 0.22
    }
  })
  const halo = artwork(128, 128, (c) => {
    const f = c.createRadialGradient(64, 64, 2, 64, 64, 64)
    f.addColorStop(0, 'white')
    f.addColorStop(0.28, '#ffffff8a')
    f.addColorStop(1, '#fff0')
    c.fillStyle = f
    c.fillRect(0, 0, 128, 128)
  })
  function sprite(parent, x, y, z, size, color, opacity, map = halo) {
    const s = new T.Sprite(
      new T.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false }),
    )
    s.position.set(x, y, z)
    s.scale.setScalar(size)
    parent.add(s)
    return s
  }
  function shadow(parent, x, y, z, width, depth, opacity) {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, depth),
      new T.MeshBasicMaterial({
        map: halo,
        color: 0x471752,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    )
    mesh.rotation.x = -pi / 2
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  shadow(table, 0, 0, 0.2, 8, 4, 0.63)
  for (const x of [-2.35, 2.35]) for (const z of [-0.71, 0.71]) shadow(table, x, 0.006, z, 1.05, 1.23, 0.86)
  const dogShade = shadow(root, 0, 0.009, 0, 4.5, 2.8, 0.89)
  for (let i = 2; i <= 28; i++) {
    if (i > 13 && i < 17) continue
    const a = pi / 2 + (2 * pi * i) / 30
    sprite(mirror, 1.56 * Math.cos(a), 1.56 * Math.sin(a), 0.34, 0.57, 0xffcf72, 0.35)
  }
  const nameplate = new T.Mesh(
    new T.PlaneGeometry(1.48, 0.615),
    new T.MeshBasicMaterial({ map: artwork(940, 380, plaque), transparent: true }),
  )
  nameplate.position.set(0, 0.465, 0.109)
  get('Plaque').add(nameplate)
  const idle = artwork(1024, 1024, glass)
  const disk = new T.Mesh(new T.CircleGeometry(1.385, 96), new T.MeshBasicMaterial({ map: idle }))
  disk.position.z = 0.158
  mirror.add(disk)
  let stream = null,
    request = 0
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const stopCamera = () => {
    request++
    if (stream) stream.getTracks().forEach((t) => t.stop())
    video.srcObject = stream = null
    if (disk.material.map !== idle) disk.material.map.dispose()
    disk.material.map = idle
    disk.material.needsUpdate = true
  }
  function cropCamera() {
    if (!stream || !video.videoWidth || disk.material.map === idle) return
    const r = video.videoWidth / video.videoHeight
    const tex = disk.material.map
    tex.center.set(0.5, 0.5)
    tex.repeat.set(-Math.min(1, 1 / r), Math.min(1, r))
  }
  video.onresize = cropCamera
  async function cameraOn() {
    stopCamera()
    const seq = request
    const src = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } },
      audio: false,
    })
    if (seq !== request) {
      src.getTracks().forEach((t) => t.stop())
      return false
    }
    video.srcObject = stream = src
    try {
      await video.play()
    } catch (err) {
      if (seq === request) stopCamera()
      throw err
    }
    if (seq !== request) return false
    const tex = new T.VideoTexture(video)
    tex.colorSpace = T.SRGBColorSpace
    disk.material.map = tex
    disk.material.needsUpdate = true
    cropCamera()
    return true
  }
  const inventory = fillDrawers(drawers)
  const trays = drawers.map((o) => o.getObjectByName('Tray'))
  const dress = outfit(mirror)
  const puppy = animateDog(get, chirp)
  const gift = new T.Group()
  scene.add(gift)
  const spark = artwork(128, 128, (c) => star(c, 64, 64, 64))
  const parcel = makeParcel(scene, loader, sprite, spark, shadow, reduce)
  const symbols = {}
  for (const [effect, glyph] of Object.entries({ hearts: '♥', kiss: '♥', snow: '❄' })) {
    symbols[effect] = artwork(128, 128, (ctx) => {
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '104px sans-serif'
      ctx.fillText(glyph, 64, 64)
    })
  }
  const sparkles = Array.from({ length: 44 }, () => sprite(scene, 0, 0, 0, 0.23, 0xffe786, 0, spark))
  let glitter = 0,
    effect = '',
    mode = '',
    aspect = 1,
    portrait = false,
    view,
    drag,
    zoom = 1
  let toy,
    assembling,
    turn = 0
  const room = makeToyRoom(scene, camera, shadow, chirp, burst, notify, choosePlaced)
  function go(next) {
    if (next !== 'Play') room.leave()
    if (next !== 'toy' && toy) {
      disposeToy(toy)
      toy = null
      assembling = null
    }
    if (mode === 'Mirror' && next !== mode) stopCamera()
    mode = next
    drag = null
    turn = 0
    zoom = 1
    if (mode !== 'Pup') puppy.play([])
  }
  async function showToy(item, fresh) {
    const model = await loadToy(item)
    if (toy) disposeToy(toy)
    toy = model
    assembling = fresh && !reduce ? assemble(model) : null
    gift.userData.size = 3.38
    gift.add(toy)
  }
  function burst(name = 'stars') {
    effect = name
    glitter = performance.now() / 1000
  }
  function resize() {
    aspect = innerWidth / innerHeight
    portrait = aspect < 0.89
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(3300000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
    view = null
  }
  resize()
  window.addEventListener('resize', resize)
  // Account for wrapping buttons and the phone's bottom safe area.
  const controls = document.querySelector('#controls')
  let floor = 0.73,
    controlsTop = 0.88
  const observeControls = new ResizeObserver(() => {
    const bar = controls.hidden ? document.querySelector('nav') : controls
    controlsTop = bar.getBoundingClientRect().top / innerHeight
    floor = Math.min(0.73, controlsTop - 19 / innerHeight)
  })
  observeControls.observe(controls)
  observeControls.observe(document.querySelector('nav'))
  let prev = 0,
    lastShadow = -1000
  function draw(now) {
    if (now - prev < 1000 / 55) return
    const dt = Math.min(0.36, (now - prev) / 1000)
    prev = now
    const t = now / 1000
    const ease = reduce ? 1 : 1 - Math.exp(-7 * dt)
    const tween = (a, b) => lerp(a, b, ease)
    const index = drawers.findIndex((o) => o.name === mode)
    const focusDog = mode === 'Pup'
    const making = mode === 'Making'
    const isToy = mode === 'toy'
    const home = mode === ''
    const editing = mode === 'Play'
    const furnished = (home || editing) && room.count > 0
    const tx = portrait ? (furnished ? -0.54 : 0) : -1.52
    table.position.x = tx
    const furnishingScale = furnished ? (portrait ? 0.79 : 0.76) : 1
    table.scale.set(portrait ? 1 : 1.1, 1, 1).multiplyScalar(furnishingScale)
    const pupX = making ? -1.42 : portrait ? (furnished ? 1.83 : 1.26) : 3.14
    let pupZ = making ? 1 : portrait ? 3.5 : 1.02
    let target = [0, 2.76, 0.05, Math.max(9.23, 10.15 / aspect), 0.18]
    if (portrait) target = [0, 2.3, 0.7, Math.max(10, 6.26 / aspect), 0.23]
    if (focusDog) {
      const height = Math.max(6.7, 4.25 / aspect, 3.65 / Math.max(0.32, floor - 0.14))
      target = [pupX, (floor - 0.5) * height - 0.12, pupZ, height, 0.12]
    }
    if (making) {
      const top = Math.max(0.13, 62 / innerHeight)
      const height = Math.max(6.88 / aspect, 4.12 / Math.max(0.2, floor - top))
      target = [0, (floor - 0.5) * height - 0.12, 1, height, 0.16]
    }
    if (mode === 'Mirror') target = [tx, 3.8, -0.4, Math.max(5.5, 4.06 / aspect), 0.03]
    if (mode === 'Plaque')
      target = [tx + table.scale.x * 1.8, 3.05, 0.08, Math.max(2.94, 1.99 / aspect), 0.08]
    if (index >= 0)
      target = [
        tx + table.scale.x * drawers[index].position.x,
        1.78,
        2.38,
        Math.max(3.47, 3.08 / aspect),
        1.12,
      ]
    if (isToy) target = [0, 1.67, 1, Math.max(6, 4.6 / aspect), 0.13]
    if (furnished) {
      const [, ty, tz, th, tilt] = target
      const depth = (fraction) => tz + ((fraction - 0.5) * th - ty * Math.cos(tilt)) / Math.sin(tilt)
      table.position.z = depth(portrait ? 0.622 : 0.669)
      pupZ = depth(portrait ? 0.654 : 0.685)
    } else table.position.z = 0
    view = view ? view.map((n, i) => tween(n, target[i])) : target
    const [x, y, z, h, angle] = view
    const w = aspect * h
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    camera.position.set(x, y + 20 * Math.sin(angle), z + 20 * Math.cos(angle))
    camera.lookAt(x, y, z)
    camera.updateProjectionMatrix()
    table.visible = !focusDog && !isToy && !making
    dog.visible = dogShade.visible = home || focusDog || editing || making
    parcel(making, t)
    gift.visible = isToy
    if (!isToy) gift.rotation.x = 0
    gift.position.set(0, 2 + 0.068 * Math.sin(t * 2.7), 1)
    gift.rotation.y = turn + (reduce ? 0 : 0.31 * Math.sin(t * 1.15))
    gift.scale.setScalar((gift.userData.size || 1) * zoom)
    if (isToy && assembling?.(t)) {
      assembling = null
      notify('Игрушка готова!')
      burst('stars')
      chirp('bark')
    }
    drawers.forEach((drawer, i) => {
      trays[i].visible = i === index || drawer.position.z > 0.2
      drawer.position.z = tween(drawer.position.z, i === index ? 2.16 : 0)
    })
    const place = puppy.update(t, burst, making && !reduce)
    const base = focusDog || making ? 1 : furnished ? (portrait ? 0.65 : 0.9) : portrait ? 0.73 : 1.1
    dog.scale.multiplyScalar(base)
    dog.position.x += pupX
    dog.position.z += pupZ
    if (portrait && !focusDog && !furnished && !making) dog.position.y -= 0.53
    dogShade.position.set(dog.position.x, Math.min(0.01, dog.position.y), dog.position.z)
    dogShade.material.opacity = 0.95 / (1 + Math.max(0, place) * 2)
    dogShade.scale.setScalar(base)
    room.update({
      visible: home || editing,
      editing,
      t,
      dt,
      view,
      width: w,
      dog,
      dogShade,
      table,
      controlsTop,
    })
    const elapsed = t - glitter
    sparkles.forEach((s, i) => {
      const idle = home && !furnished && i < 10
      const pulse = glitter && elapsed < 2.7
      s.visible = !!(idle || pulse)
      if (!s.visible) return
      const a = i * 2.4 + t * 0.6
      const radius = 0.5 + (i % 7) * 0.135
      if (pulse) {
        s.material.map = symbols[effect] || spark
        s.position.set(
          x + w * 0.39 * Math.sin(a) * radius,
          y + h * (0.48 - ((elapsed * 0.54 + i * 0.38) % 1)),
          z + 2.35,
        )
        s.material.color.set(
          effect === 'snow'
            ? 0xffffff
            : effect === 'hearts'
              ? 0xff70ba
              : effect === 'rainbow'
                ? new T.Color().setHSL((i * 0.034 + t * 0.3) % 1, 0.81, 0.65)
                : 0xffe074,
        )
        s.scale.setScalar(h * 0.045)
        s.material.opacity = Math.min(1, 2.7 - elapsed)
      } else {
        s.material.map = spark
        s.position.set(
          i < 6 ? tx + 2.23 * Math.cos(i * 0.79) : pupX + 1.79 * Math.cos(i * 1.52),
          i < 6 ? 3.98 + 1.48 * Math.sin(i * 0.79) : 2.7 + 1.22 * Math.sin(i * 1.52),
          1.9,
        )
        s.scale.setScalar(0.25 + 0.07 * Math.sin(a))
        s.material.color.set(0xffedab)
        s.material.opacity = Math.max(0, Math.sin(t * 1.6 + i * 5))
      }
    })
    if (now - lastShadow > 86) {
      renderer.shadowMap.needsUpdate = true
      lastShadow = now
    }
    renderer.render(scene, camera)
  }
  renderer.setAnimationLoop(draw)
  const ray = new T.Raycaster()
  function indexForItem(node) {
    return node.parent.parent.name === mode
  }
  function pick(e) {
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera)
    const targets = mode === 'Pup' || mode === 'Play' ? [dog] : mode ? [...drawers, mirror] : [dog, table]
    for (const hit of ray.intersectObjects(targets)) {
      let node = hit.object
      while (node) {
        if (node.userData.item && indexForItem(node)) return node.userData.item
        if (['Beauty', 'Jewels', 'Pup', 'Mirror', 'Plaque', 'Brushes'].includes(node.name)) return node.name
        if (node === table) return hit.point.x < table.position.x ? 'Beauty' : 'Jewels'
        node = node.parent
      }
    }
  }
  function paint(e, start) {
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera)
    dress.apply(ray.intersectObject(disk)[0]?.uv, start)
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    if ((!mode || mode === 'Play') && room.start(e)) {
      canvas.setPointerCapture(e.pointerId)
      return
    }
    if (mode === 'Mirror') paint(e, true)
    drag = [e.clientX, e.clientY, turn, gift.rotation.x]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || room.move(e)) return
    if (!drag) {
      canvas.style.cursor = mode === 'toy' || room.hit(e) ? 'grab' : pick(e) ? 'pointer' : 'default'
      return
    }
    if (mode === 'Mirror') paint(e, false)
    if (mode === 'toy') {
      turn = drag[2] + (e.clientX - drag[0]) * 0.016
      gift.rotation.x = drag[3] + (e.clientY - drag[1]) * 0.016
    }
  }
  canvas.onpointercancel = (e) => {
    room.end(e)
    drag = null
  }
  canvas.onpointerup = (e) => {
    if (!e.isPrimary || room.end(e)) return
    if (
      drag &&
      Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 10 &&
      mode !== 'toy' &&
      mode !== 'Mirror'
    ) {
      const target = pick(e)
      if (mode === 'Play' && !target) room.tapFloor(e)
      else click(target)
    }
    drag = null
  }
  return {
    go,
    burst,
    get assembling() {
      return !!assembling
    },
    showToy,
    room,
    thumbnail: (bytes) => thumbnail(renderer, scene.environment, bytes),
    inventory,
    dress,
    play: puppy.play,
    stopCamera,
    cameraOn,
    zoom: (by) => {
      zoom = T.MathUtils.clamp(zoom * by, 0.48, 1.44)
    },
    spin: () => {
      turn += pi / 2
    },
  }
}
