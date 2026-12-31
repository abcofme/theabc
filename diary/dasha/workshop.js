import * as T from 'three'

// All motion here runs in the room's existing animation loop.
export function makeParcel(scene, loader, sprite, spark, shadow, reduce) {
  const box = new T.Group()
  const lights = new T.Group()
  scene.add(box, lights)
  const shade = shadow(lights, 1.55, 0, 1, 4.8, 2.8, 0.78)
  const sparks = Array.from({ length: 30 }, (_, i) =>
    sprite(lights, 0, 0, 0, 0.2, [0xffe379, 0xffffff, 0x98fffc][i % 3], 1, spark),
  )
  const stars = []
  let lid
  loader
    .loadAsync('/parcel.glb')
    .then(({ scene: parcel }) => {
      box.add(parcel)
      lid = parcel.getObjectByName('Lid')
      const star = parcel.getObjectByName('WandStar')
      for (let i = 0; i < 6; i++) {
        const charm = star.clone()
        lights.add(charm)
        stars.push(charm)
      }
    })
    .catch(() => {
      // The order and its progress indicator still work without the ornament.
    })
  return (visible, time) => {
    lights.visible = box.visible = visible
    if (!visible) return
    const t = reduce ? 0.7 : time
    const float = Math.sin(t * 2.8)
    const open = (0.5 + 0.5 * Math.sin(t * 2)) ** 2
    box.position.set(1.55, 0.48 + 0.17 * float, 1)
    box.rotation.set(0.08, -0.37 + 0.32 * Math.sin(1.5 * t), 0.08 * Math.cos(2.8 * t))
    if (lid) {
      lid.position.y = 1.53 + 0.51 * open
      lid.rotation.z = open * 0.22
    }
    shade.material.opacity = 0.64 - 0.14 * float
    stars.forEach((star, i) => {
      const a = (i * Math.PI) / 3 + t * 1.5
      star.position.set(1.55 + 1.45 * Math.cos(a), 1.72 + 1.37 * Math.sin(a), 1 + 1.32 * Math.cos(a + 0.65))
      star.rotation.set(Math.PI / 2 + 0.1, 0.38 * Math.sin(t * 2 + i), a, 'ZYX')
      star.scale.setScalar(0.19 + Math.sin(a) * 0.04)
    })
    sparks.forEach((s, i) => {
      const p = (t * 0.66 + i / sparks.length) % 1
      const wave = Math.sin(Math.PI * p)
      const phase = i * 18 + t * 4
      s.position.set(
        -0.88 + 2.43 * p,
        1.12 + p * 0.9 + wave * (1.24 + Math.sin(phase) * 0.47),
        2.8 + wave * Math.cos(phase) * 0.35,
      )
      s.scale.setScalar(wave * (i % 4 === 0 ? 0.32 : 0.135))
    })
  }
}

// Assemble the actual GLB meshes in layers. Restore their exact exported
// scales and positions at the end so rotation and zoom still work normally.
export function assemble(model) {
  model.updateMatrixWorld(true)
  const parts = []
  model.traverse((node) => {
    if (!node.isMesh) return
    const size = new T.Box3().setFromObject(node).getSize(new T.Vector3())
    parts.push({
      node,
      volume: size.x * size.y * size.z,
      scale: node.scale.clone(),
      position: node.position.clone(),
    })
  })
  // Start with the silhouette, then add smaller features and decorations.
  parts.sort((a, b) => b.volume - a.volume)
  let start
  return (t) => {
    start ??= t
    const elapsed = t - start
    for (const [i, part] of parts.entries()) {
      const p = T.MathUtils.clamp((elapsed - (1.62 * i) / parts.length) / 0.58, 0, 1)
      const { node, scale, position } = part
      node.scale.copy(scale).multiplyScalar(p + 0.35 * Math.sin(Math.PI * p))
      node.position.copy(position)
      node.position.y += (1 - p) ** 2 * 1.7
      node.position.x += (i % 2 ? -1 : 1) * (1 - p) ** 2 * 1.2
    }
    return elapsed >= 2.2
  }
}
