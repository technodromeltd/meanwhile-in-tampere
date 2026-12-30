import * as THREE from 'three'
// The shadow map needs no colours: all solid parts of a piece (props3d.js: a level l with its meshes l.ms and one list of places) go into it as ONE mesh with
// nothing but positions. That is one draw call for each kind and level instead of one for each material, and one vertex layout for all of them.
const M = {}
export function oneShadow(l) {
  const L = l.ms.filter((q) => q.castShadow && !(q.material.alphaTest > 0) && !q.depthOwn)
  if (!L.length) return
  let nv = 0,
    ni = 0,
    two = false
  for (const { geometry: g, material: m } of L) {
    nv += g.attributes.position.count
    ni += g.index ? g.index.count : g.attributes.position.count
    two ||= m.side === THREE.DoubleSide
  }
  const P = new Float32Array(nv * 3),
    I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  let v = 0,
    n = 0
  for (const { geometry: g } of L) {
    const p = g.attributes.position,
      c = p.count
    for (let i = 0; i < c; i++) {
      P[(v + i) * 3] = p.getX(i)
      P[(v + i) * 3 + 1] = p.getY(i)
      P[(v + i) * 3 + 2] = p.getZ(i)
    }
    if (g.index) {
      const A = g.index.array
      for (let i = 0; i < A.length; i++) I[n++] = A[i] + v
    } else for (let i = 0; i < c; i++) I[n++] = v + i
    v += c
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(P, 3))
  g.setIndex(new THREE.BufferAttribute(I, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const q = (l.sh = new THREE.InstancedMesh(
    g,
    (M[two] ||= new THREE.MeshBasicMaterial({ side: two ? THREE.DoubleSide : THREE.FrontSide })),
    1
  ))
  q.instanceMatrix = l.im
  q.matrixAutoUpdate = false
  q.frustumCulled = false
  q.castShadow = true
  q.receiveShadow = false
  q.visible = false
  q.layers.mask = 2
  q.name = 'shadow of ' + (l.ms[0].material.name || 'a piece')
  q.onBeforeShadow = () => {
    q.count = l.nn > l.nt ? l.nn : l.ns
  }
  for (const m of L) {
    m.castShadow = false
    m.userData.cast = true
  }
}
