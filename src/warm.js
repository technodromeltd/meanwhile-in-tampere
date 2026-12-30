import * as THREE from 'three'
// Shaders are translated before the first picture that needs them, side by side in the browser's own threads (KHR_parallel_shader_compile).
// One object stands for all that share its material and the same kind of numbers; the shadow pass has shaders of its own.
const kind = (o, m) => {
  const a = o.geometry.attributes
  return [
    m.uuid,
    o.isInstancedMesh ? (o.instanceColor ? 2 : 1) : 0,
    a.color ? a.color.itemSize : 0,
    a.uv ? 1 : 0,
    a.uv1 ? 1 : 0,
    a.tangent ? 1 : 0,
    a.normal ? 1 : 0,
    o.type
  ].join()
}
const depth = new Map(),
  dep = (side, map, at) => {
    const k = [side, map ? 1 : 0, at].join()
    if (!depth.has(k)) depth.set(k, new THREE.MeshDepthMaterial({ side, map, alphaTest: at }))
    return depth.get(k)
  },
  own = (d, m) => {
    d.side = m.shadowSide ?? SS[m.side]
    d.map = m.map
    d.alphaMap = m.alphaMap
    d.alphaTest = m.alphaTest
    return d
  },
  SS = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }
export async function warm(r, scene, camera, root = scene, limit = 9000) {
  const S = new Map(),
    D = new Map(),
    ps = []
  root.traverse((o) => {
    if (!o.geometry || !(o.isMesh || o.isPoints || o.isLine)) return
    for (const m of [].concat(o.material || [])) {
      const k = kind(o, m)
      if (!S.has(k)) S.set(k, o)
      if (o.castShadow && r.shadowMap.enabled) {
        const d = o.customDepthMaterial
            ? own(o.customDepthMaterial, m)
            : dep(m.shadowSide ?? SS[m.side], m.map || null, m.alphaTest || 0), // as three.js sets them in the shadow pass
          q = kind(o, d)
        if (!D.has(q)) D.set(q, [o, d])
      }
    }
  })
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
    old = r.getRenderTarget(),
    fog = scene.fog,
    list = (L) => ({ traverse: (f) => L.forEach(f), traverseVisible() {} })
  try {
    r.setRenderTarget(rt)
    ps.push(r.compileAsync(list([...S.values()]), camera, scene))
    scene.fog = null
    if (D.size)
      ps.push(
        r.compileAsync(
          list([...D.values()].map(([o, d]) => Object.assign(Object.create(o), { material: d }))),
          camera,
          scene
        )
      )
  } finally {
    scene.fog = fog
    r.setRenderTarget(old)
  }
  let t
  await Promise.race([Promise.all(ps).catch(() => {}), new Promise((q) => (t = setTimeout(q, limit)))])
  clearTimeout(t)
  rt.dispose()
}
// for meshes that are put into the scene one after the other: the first with a material waits for its shaders
const did = new WeakMap()
export const first = (r, scene, camera, m) => {
  if (!did.has(m.material)) did.set(m.material, warm(r, scene, camera, m))
  return did.get(m.material)
}
// the full-screen steps after the picture: their materials lie in the fields of every pass
export function warmPost(r, camera, passes) {
  const g = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'),
    L = [],
    seen = new Set(),
    look = (o, n) => {
      if (!o || typeof o !== 'object' || seen.has(o) || n > 2) return
      seen.add(o)
      if (o.isMaterial) return void (o.isMeshBasicMaterial || o.isMeshStandardMaterial || L.push(new THREE.Mesh(g, o)))
      if (o.isObject3D && !o.isMesh) return
      if (o.isTexture || o.isWebGLRenderTarget) return
      for (const k in o) if (!/^(scene|camera|_camera|renderer)$/.test(k)) look(o[k], n + 1)
    }
  for (const p of passes) look(p, 0)
  const s = new THREE.Scene(),
    rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
    old = r.getRenderTarget()
  let p
  try {
    r.setRenderTarget(rt)
    p = r.compileAsync({ traverse: (f) => L.forEach(f), traverseVisible() {} }, camera, s)
  } finally {
    r.setRenderTarget(old)
  }
  return p
    .catch(() => {})
    .then(() => {
      rt.dispose()
      g.dispose()
    })
}
