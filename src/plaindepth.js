import * as THREE from 'three'
// Chrome on a Mac keeps the last 97 or so states of the graphics card (a shader with one layout of its numbers and one kind of picture to draw into). A picture that
// needs more has every one of them built anew, 41 millionths of a second each, in every picture: 4 to 5 ms. So their number counts more than that of the draw calls.
// Solid things need no picture in the shadow map: here all of them share two shaders (alone, in a list), whatever their material and side.
const C = new Map(),
  none = { get: () => null, set() {}, configurable: true }
export const plain = (o) => {
  const m = o.material
  if (
    !m ||
    Array.isArray(m) ||
    m.alphaTest > 0 ||
    m.alphaToCoverage ||
    (m.displacementMap && m.displacementScale) ||
    o.isSkinnedMesh ||
    o.morphTargetInfluences
  )
    return undefined
  const k = o.isInstancedMesh ? 1 : 0
  let d = C.get(k)
  if (!d) {
    C.set(k, (d = new THREE.MeshDepthMaterial()))
    for (const n of ['map', 'alphaMap']) Object.defineProperty(d, n, none)
  }
  return d
}
Object.defineProperty(THREE.Mesh.prototype, 'customDepthMaterial', {
  get() {
    return this.depthOwn ?? plain(this)
  },
  set(v) {
    this.depthOwn = v
  },
  configurable: true
})
// and the colours of a list are left out: two shaders
export function plainShadows(r) {
  const f = r.renderBufferDirect
  r.renderBufferDirect = (cam, scene, g, m, o, k) => {
    const c = o.instanceColor
    if (!c || m !== C.get(1)) return f.call(r, cam, scene, g, m, o, k)
    o.instanceColor = null
    f.call(r, cam, scene, g, m, o, k)
    o.instanceColor = c
  }
}
// normals as the ground has them (four short numbers)
export function short(g) {
  const n = g.attributes.normal,
    a = new Int16Array(n.count * 4)
  for (let i = 0; i < n.count; i++) {
    a[i * 4] = n.getX(i) * 32767
    a[i * 4 + 1] = n.getY(i) * 32767
    a[i * 4 + 2] = n.getZ(i) * 32767
  }
  g.setAttribute('normal', new THREE.BufferAttribute(a, 4, true))
  return g
}
