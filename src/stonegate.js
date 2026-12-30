// The gate house in the wall before the cathedral. The model of the city had a closed box of planks there; in photographs (Wikimedia Commons) it is a small house of granite
// with an arch one walks through and a steep pointed roof of red tiles. One mesh in the common material of the small things, so no picture and no new shader.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { propMat } from './models.js'
import { GONE, CUT } from './places.js'
// outline in the city model, its middle, and the turn that brings z to the street; all heights from Y0, the pavement before the arch
const BOX = [
    [354.3, -443.4],
    [354.9, -438.7],
    [359.6, -439.4],
    [358.9, -444.1]
  ],
  C = [356.93, -441.4],
  A = -1.4228,
  Y0 = 95.2,
  H = 2.36,
  R = 1.25,
  S = 2.5,
  EAVE = 4.15,
  TIP = 8.4
GONE.push({ name: 'gate house of the cathedral', footprint: [BOX], min: [354, 0, -445], max: [360, 0, -438] })
CUT.push({ ring: BOX.map(([x, z]) => [C[0] + (x - C[0]) * 1.06, C[1] + (z - C[1]) * 1.06]) })
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
export const gateHouse = () => {
  const P = [],
    put = (g, k) => {
      const n = g.attributes.position.count,
        c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) c.set(k, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
      g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n), 1))
      P.push(g)
    },
    box = (w, h, t, x, y, z, k, rz = 0) => put(new THREE.BoxGeometry(w, h, t).rotateZ(rz).translate(x, y, z), k),
    granite = () => {
      const v = 0.17 + rnd() * 0.13,
        w = rnd()
      return w < 0.22 ? [v * 1.14, v * 0.93, v * 0.84] : [v, v * 0.985, v * 0.95]
    },
    JOINT = [0.085, 0.082, 0.077],
    CO = 0.4
  // the two fronts: courses of blocks, the ring of the arch, dark joints behind them
  for (const f of [1, -1]) {
    for (let y = -0.5; y < EAVE - 0.01; y += CO) {
      const h = Math.min(CO, EAVE - y),
        q = y + h / 2 - S,
        in_ = q < 0 ? R + 0.02 : q < R + 0.34 ? Math.sqrt((R + 0.34) ** 2 - q * q) : 0
      const run = (x0, x1) => {
        let x = x0
        while (x < x1 - 0.02) {
          let w = 0.42 + rnd() * 0.55
          if (x1 - x - w < 0.3) w = x1 - x
          const d = 0.3 + rnd() * 0.05
          box(w - 0.018, h - 0.018, d, x + w / 2, y + h / 2, f * (H - 0.15 + d / 2), granite())
          x += w
        }
      }
      if (in_) {
        run(-H, -in_)
        run(in_, H)
      } else run(-H, H)
    }
    for (let i = 0; i < 13; i++) {
      const t = (Math.PI * (i + 0.5)) / 13
      box(
        0.4,
        (Math.PI * (R + 0.2)) / 13 - 0.012,
        0.4,
        Math.cos(t) * (R + 0.2),
        S + Math.sin(t) * (R + 0.2),
        f * (H + 0.06),
        granite(),
        t
      )
    }
    const N = 24
    for (let i = 0; i < N; i++) {
      const w = (2 * H) / N,
        x = -H + (i + 0.5) * w,
        e = Math.max(0, Math.abs(x) - w / 2),
        b = e < R + 0.05 ? S + Math.sqrt(Math.max(0, (R + 0.05) ** 2 - e * e)) : -0.5
      if (EAVE - b > 0.02) box(w, EAVE - b, 0.12, x, (EAVE + b) / 2, f * (H - 0.1), JOINT)
    }
  }
  // the sides, outside and in the passage, and the vault over it
  for (const s of [1, -1])
    for (const [X, top] of [
      [H - 0.02, EAVE],
      [R + 0.13, S]
    ]) {
      box(0.1, top + 0.5, 2 * H, s * X, (top - 0.5) / 2, 0, JOINT)
      for (let y = -0.5; y < top - 0.01; y += CO) {
        const h = Math.min(CO, top - y)
        let z = -H
        while (z < H - 0.02) {
          let w = 0.45 + rnd() * 0.6
          if (H - z - w < 0.3) w = H - z
          box(0.16, h - 0.018, w - 0.018, s * X, y + h / 2, z + w / 2, granite())
          z += w
        }
      }
    }
  for (let i = 0; i < 11; i++) {
    const t = (Math.PI * (i + 0.5)) / 11
    for (let k = 0; k < 5; k++) {
      const w = (2 * H) / 5
      box(
        0.16,
        (Math.PI * R) / 11 + 0.012,
        w - 0.012,
        Math.cos(t) * (R + 0.1),
        S + Math.sin(t) * (R + 0.1),
        -H + (k + 0.5) * w,
        granite(),
        t
      )
    }
  }
  // the roof: four slopes of red tiles in courses that overlap, boards under the eaves
  const E = H + 0.42,
    rows = 26,
    y1 = EAVE - 0.12,
    pos = [],
    nor = [],
    col = [],
    n = [0, E, TIP - y1],
    l = Math.hypot(...n),
    v = (x, y, z, m, k, u) => {
      const c = [1, 0, -1, 0][u],
        s = [0, 1, 0, -1][u]
      pos.push(c * x + s * z, y, -s * x + c * z)
      nor.push(c * m[0] + s * m[2], m[1], -s * m[0] + c * m[2])
      col.push(...k)
    }
  for (const q of [0, 1, 2]) n[q] /= l
  for (let u = 0; u < 4; u++)
    for (let i = 0; i < rows; i++) {
      const a = i / rows,
        b = (i + 1) / rows,
        za = E * (1 - a) + 0.035 * n[2],
        zb = E * (1 - b),
        ya = y1 + (TIP - y1) * a + 0.035 * n[1],
        yb = y1 + (TIP - y1) * b,
        m = Math.max(1, Math.round((2 * za) / 0.27))
      for (let j = 0; j < m; j++) {
        const x0 = za * ((2 * j) / m - 1),
          x1 = za * ((2 * (j + 1)) / m - 1),
          f = zb / za,
          g = 0.78 + rnd() * 0.4,
          k = [0.4 * g, 0.088 * g, 0.034 * g],
          d = [0.13 * g, 0.03 * g, 0.014 * g]
        for (const [x, t] of [
          [x0, 0],
          [x1, 0],
          [x1, 1],
          [x0, 0],
          [x1, 1],
          [x0, 1]
        ])
          v(t ? x * f : x, t ? yb : ya, t ? zb : za, n, k, u)
        for (const [x, t] of [
          [x0, 1],
          [x1, 1],
          [x1, 0],
          [x0, 1],
          [x1, 0],
          [x0, 0]
        ])
          v(x, t ? ya - 0.05 : ya, za - (t ? 0.02 : 0), [0, -0.3, 0.95], d, u)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setAttribute('aE', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  box(2 * E - 0.04, 0.07, 2 * E - 0.04, 0, EAVE - 0.08, 0, [0.13, 0.075, 0.04])
  put(new THREE.ConeGeometry(0.09, 0.5, 8).translate(0, TIP + 0.16, 0), [0.1, 0.13, 0.12])
  return mergeGeometries([...P.map((q) => (q.index ? q.toNonIndexed() : q)), g])
}
export const stoneGate = (W) => {
  // the house is open now: only the two piers beside the arch stand in one's way
  for (let k = 0; k < 3; k++) {
    const p = W.house(C[0], C[1], -1e3)
    if (!p) break
    p[0] = -1e4
  }
  const near = (x, z) => BOX.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.4)
  for (const p of BOX)
    for (const q of BOX)
      for (const s of W.segs((p[0] + q[0]) / 2, (p[1] + q[1]) / 2))
        if (near(s[0], s[1]) && near(s[2], s[3])) s[4] = -1e4
  const c = Math.cos(A),
    s = Math.sin(A)
  for (const k of [1, -1])
    W.addWall([
      Y0 + TIP - 3,
      ...[
        [R, H + 0.2],
        [H, H + 0.2],
        [H, -H - 0.2],
        [R, -H - 0.2]
      ].flatMap(([x, z]) => [C[0] + c * x * k + s * z, C[1] - s * x * k + c * z])
    ])
  const m = new THREE.Mesh(gateHouse().rotateY(A).translate(C[0], Y0, C[1]), propMat({ r: 0.86, m: 0 }))
  m.name = 'gate of the cathedral'
  m.receiveShadow = m.castShadow = true
  m.matrixAutoUpdate = false
  return m
}
