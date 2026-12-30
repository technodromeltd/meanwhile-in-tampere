// Pieces of ground and low decks that the world file lists among the buildings (roof kind 21 with aD.y = 1): they get the terrain's own material, so that they look like the paving, asphalt or grass in the aerial photo.
// They share the vertices of the chunk; its index is emptied in place, because facades3d.js counts triangles from its end.
import * as THREE from 'three'
// Heaps on the terrace of the Tempo house that the laser scan took for ground (parasols, a building site): [x0, z0, x1, z1, height, slope of the ground round it]
const FLAT = [
  [22, 84, 41, 104, 83.55, 1.5],
  [22, 104, 41, 121, 84.3, 1]
]
export const tame = (x, z, y) => {
  for (const [a, b, c, d, h, k] of FLAT) {
    const e = Math.hypot(Math.max(a - x, x - c, 0), Math.max(b - z, z - d, 0))
    if (e < 5) y = Math.min(y, h + e * k)
  }
  return y
}
// a deck [a, b, c, x, z, ...] with y = ax + bz + c, laid through the lowered ones
export const tameDeck = (p) => {
  const n = p.length
  let q = false
  if (Math.hypot(p[7] - p[3], p[8] - p[4]) > 20) return p
  /* a whole span of Hämeensilta that only touches the place with a corner: it was tilted, people sank into the paving and the rails went under it */ for (
    let i = 3;
    i < n;
    i += 2
  )
    q ||= tame(p[i], p[i + 1], 1e3) < 1e3
  if (!q) return p
  const x = p[3],
    z = p[4],
    X = p[5],
    Z = p[6],
    u = p[n - 2],
    v = p[n - 1],
    h = (x, z) => tame(x, z, p[0] * x + p[1] * z + p[2]),
    y = h(x, z),
    a = h(X, Z) - y,
    b = h(u, v) - y,
    d = (X - x) * (v - z) - (u - x) * (Z - z)
  if (Math.abs(d) < 1e-6) return p
  p[0] = (a * (v - z) - b * (Z - z)) / d
  p[1] = (b * (X - x) - a * (u - x)) / d
  p[2] = y - p[0] * x - p[1] * z
  return p
}
export function splitLids(g, mats, W, scene) {
  {
    const D = g.attributes.aD.array,
      Q = g.attributes.position.array,
      N = g.attributes.normal.array,
      low = new Map(),
      key = (o) => Math.round(Q[o] * 5) * 65536 + Math.round(Q[o + 2] * 5)
    for (let v = 0; v * 4 < D.length; v++)
      if (D[v * 4 + 2] === 21 && D[v * 4 + 1] === 1) {
        const o = v * 3,
          y = tame(Q[o], Q[o + 2], Q[o + 1])
        if (y < Q[o + 1] - 0.01) {
          low.set(key(o), [Q[o + 1], y])
          Q[o + 1] = y
          N[v * 4] = N[v * 4 + 2] = 0
          N[v * 4 + 1] = 127
        }
      }
    if (low.size)
      for (let v = 0; v * 4 < D.length; v++) {
        const o = v * 3
        if (Q[o] < 17 || Q[o] > 46 || Q[o + 2] < 79 || Q[o + 2] > 126 || (D[v * 4 + 2] === 21 && D[v * 4 + 1] === 1))
          continue
        const h = low.get(key(o))
        if (h && Math.abs(Q[o + 1] - h[0]) < 0.3) Q[o + 1] = h[1]
      }
  } // the walls that held those heaps go down with them
  const A = g.attributes.aD.array,
    I = g.index.array,
    P = g.attributes.position.array,
    out = [],
    x0 = W.meta.x0,
    z0 = W.meta.z0
  for (let q = 0; q < I.length; q += 3) {
    const v = I[q] * 4
    if (A[v + 2] !== 21 || A[v + 1] !== 1) continue
    const m = (o) => (P[I[q] * 3 + o] + P[I[q + 1] * 3 + o] + P[I[q + 2] * 3 + o]) / 3,
      t =
        Math.min(3, Math.max(0, Math.floor((m(2) - z0) / 768))) * 5 +
        Math.min(4, Math.max(0, Math.floor((m(0) - x0) / 768)))
    ;(out[t] ||= []).push(I[q], I[q + 1], I[q + 2])
    I[q + 1] = I[q + 2] = I[q]
  }
  out.forEach((ix, t) => (W.lidsOf ||= []).push([t, ix, g]))
}
// All pieces of a 768 m tile become one mesh: 20 at most, not one for every chunk (62 draw calls in a street's view)
export function joinLids(mats, W, scene) {
  const T = []
  for (const e of W.lidsOf || []) (T[e[0]] ||= []).push(e)
  W.lidsOf = null
  T.forEach((L, t) => {
    let nv = 0,
      ni = 0
    const M = L.map(([, ix, g]) => {
        const m = new Map()
        for (const k of ix) if (!m.has(k)) m.set(k, nv++)
        ni += ix.length
        return m
      }),
      P = new Float32Array(nv * 3),
      N = new Int16Array(nv * 4) /* like the ground's own: one state of the card for both (plaindepth.js) */,
      D = new Uint8Array(nv * 4),
      I = new Uint32Array(ni)
    let q = 0
    L.forEach(([, ix, g], j) => {
      const p = g.attributes.position.array,
        n = g.attributes.normal.array,
        d = g.attributes.aD.array
      for (const [k, v] of M[j])
        for (let c = 0; c < 4; c++) {
          if (c < 3) P[v * 3 + c] = p[k * 3 + c]
          N[v * 4 + c] = Math.max(-127, n[k * 4 + c]) * 258
          D[v * 4 + c] = d[k * 4 + c]
        }
      for (const k of ix) I[q++] = M[j].get(k)
    })
    const l = new THREE.BufferGeometry()
    l.setAttribute('position', new THREE.BufferAttribute(P, 3))
    l.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
    l.setAttribute('aD', new THREE.BufferAttribute(D, 4))
    l.setIndex(new THREE.BufferAttribute(I, 1))
    l.computeBoundingSphere()
    const m = new THREE.Mesh(l, mats[t])
    m.receiveShadow = true
    m.castShadow = false
    m.matrixAutoUpdate = false
    m.name = 'lids'
    scene.add(m)
    ;(W.lids ||= []).push(m)
  })
}
// the world for what lies on the ground (kerbs, trees): its height is that of the drawn ground, the finer one beside walls too, which lies up to .3 m above the 4 m grid
export const finer = (W, up = 0.3) =>
  Object.assign(Object.create(W), { base: W, height: (x, z) => W.ground(x, z, W.height(x, z) + up - 1.7) })
