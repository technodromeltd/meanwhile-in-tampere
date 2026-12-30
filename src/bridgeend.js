import * as THREE from 'three'
// The pavement at the east end of Haemeensilta, beside the balustrade: the quay model takes the old ground sheet away a little too far, and one saw the
// river through a wedge in the paving. A level piece of the same paving reaches to the pillar and to the wall of the stairs; the waves of the laser scan beside it go flat.
const Y = 88.32,
  P = [
    [103.9, 66.1],
    [113.44, 66.9],
    [113.43, 68.86],
    [107.8, 69.93],
    [106.95, 70.62],
    [106.6, 71.2],
    [106.15, 71.2]
  ],
  SKIRT = [3, 4, 5]
const stairs = (x, z) => x > 107.6 && x < 113.6 && z > 69.93 - (x - 107.8) * 0.19 && z < 72.6
export function bridgeEnd(W, scene) {
  const near = (W.lids || []).filter((m) => {
      const s = m.geometry.boundingSphere
      return Math.hypot(s.center.x - 107, s.center.z - 69) < s.radius + 6
    }),
    done = new Set(),
    seen = new Set()
  let src = null
  for (const m of near) {
    const g = m.geometry,
      p = g.attributes.position,
      D = g.attributes.aD,
      I = g.index,
      q = p.array,
      n = p.itemSize
    if (p.isInterleavedBufferAttribute || D.isInterleavedBufferAttribute) continue
    for (let i = 0; i < I.count; i += 3) {
      const a = I.array[i],
        b = I.array[i + 1],
        c = I.array[i + 2]
      if (a === b) continue
      const x = (q[a * n] + q[b * n] + q[c * n]) / 3
      if (x < 103 || x > 114.5) continue
      const z = (q[a * n + 2] + q[b * n + 2] + q[c * n + 2]) / 3
      if (z < 63 || z > 73) continue
      const y = (q[a * n + 1] + q[b * n + 1] + q[c * n + 1]) / 3
      if (y < 86.9) continue
      src = m
      if (stairs(x, z) && y < 88.3) {
        I.array[i + 1] = I.array[i + 2] = a
        I.addUpdateRange(i, 3)
        I.needsUpdate = true
        continue
      } // it lay over the steps
      for (const v of [a, b, c]) {
        const X = q[v * n],
          Z = q[v * n + 2],
          y0 = q[v * n + 1],
          t = Math.min(1, (Z - 62.4) / 3.5)
        if (seen.has(v)) continue
        seen.add(v)
        if (
          X > 102.5 &&
          X < 113.6 &&
          t > 0 &&
          Z < 70.1 &&
          !stairs(X, Z) &&
          Math.abs(y0 - Y) < 0.6 &&
          (t === 1 || y0 > Y - 0.012)
        ) {
          q[v * n + 1] = y0 + (Y - 0.012 - y0) * t
          if (!done.has(p)) done.add(p)
          p.addUpdateRange(v * n, n)
        }
      }
    }
  }
  for (const p of done) p.needsUpdate = true
  if (!src) return null
  const s = src.geometry.attributes,
    pos = [],
    nor = [],
    idx = [],
    N = P.length
  for (const [x, z] of P) {
    pos.push(x, Y, z)
    nor.push(0, 1, 0)
  }
  for (const t of THREE.ShapeUtils.triangulateShape(
    P.map(([x, z]) => new THREE.Vector2(x, z)),
    []
  )) {
    const [a, b, c] = t,
      k = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
    idx.push(...(k > 0 ? [a, c, b] : [a, b, c]))
  }
  for (let i = 0; i + 1 < SKIRT.length; i++) {
    const [x, z] = P[SKIRT[i]],
      [X, Z] = P[SKIRT[i + 1]],
      l = Math.hypot(X - x, Z - z),
      nx = -(Z - z) / l,
      nz = (X - x) / l,
      sg = nz < 0 ? -1 : 1,
      k = pos.length / 3
    for (const [a, b] of [
      [x, z],
      [X, Z]
    ])
      for (const y of [Y, 85.4]) {
        pos.push(a, y, b)
        nor.push(nx * sg, 0, nz * sg)
      }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const c = pos.length / 3,
    g = new THREE.BufferGeometry(),
    mk = (at, f) => {
      const a = new at.array.constructor(c * at.itemSize)
      for (let i = 0; i < c; i++) f(a, i * at.itemSize, i)
      return new THREE.BufferAttribute(a, at.itemSize, at.normalized)
    },
    k1 = s.normal.array instanceof Int8Array ? 127 : s.normal.array instanceof Int16Array ? 32767 : 1
  g.setAttribute(
    'position',
    mk(s.position, (a, o, i) => a.set(pos.slice(i * 3, i * 3 + 3), o))
  )
  g.setAttribute(
    'normal',
    mk(s.normal, (a, o, i) => {
      for (let e = 0; e < 3; e++) a[o + e] = nor[i * 3 + e] * k1
    })
  )
  g.setAttribute(
    'aD',
    mk(s.aD, (a, o) => a.set([0, 1, 21, 250], o))
  )
  g.setIndex(idx)
  g.computeBoundingSphere()
  const m = new THREE.Mesh(g, src.material)
  m.name = 'bridge end'
  m.receiveShadow = true
  m.matrixAutoUpdate = false
  scene.add(m)
  ;(W.lids ||= []).push(m)
  W.addDeck?.([0, 0, Y, ...P.flat()])
  return m
}
