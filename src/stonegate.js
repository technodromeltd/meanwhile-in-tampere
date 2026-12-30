// The gate house in the wall before the cathedral stands in the model of the city as a box of planks. Here its two open sides get a front of granite blocks with an arch and a gate of boards in it.
// One mesh in the common material of the small things, so no picture and no new shader.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { propMat } from './models.js'
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
// l, r: ends along the wall, a, b: height of the roof at both ends, m: middle of the arch, R: its half width, s: where the arch begins
export const stoneFront = ({ l, r, a, b, m, R, s, d = 0.3 }) => {
  const P = [],
    box = (w, h, t, x, y, z, k, rz = 0) => {
      const g = new THREE.BoxGeometry(w, h, t)
      if (rz) g.rotateZ(rz)
      g.translate(x, y, z)
      const n = g.attributes.position.count,
        c = new Float32Array(n * 3),
        e = new Float32Array(n)
      for (let i = 0; i < n; i++) c.set(k, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(c, 3))
      g.setAttribute('aE', new THREE.BufferAttribute(e, 1))
      P.push(g)
    }
  const G = () => {
      const v = 0.15 + rnd() * 0.13,
        w = rnd()
      return w < 0.18 ? [v * 1.12, v * 0.92, v * 0.84] : [v, v * 0.99, v * 0.96]
    },
    top = (x) => a + ((b - a) * (x - l)) / (r - l),
    H = 0.4
  box(r - l, Math.min(a, b), 0.1, (l + r) / 2, Math.min(a, b) / 2, 0.05, [0.075, 0.072, 0.068]) // joints
  for (let y = -0.5; y < Math.max(a, b); y += H) {
    const q = y + H / 2 - s,
      in_ = q < 0 ? R : q < R + 0.34 ? Math.sqrt((R + 0.34) ** 2 - q * q) : 0
    const run = (x0, x1) => {
      let x = x0
      while (x < x1 - 0.02) {
        let w = 0.42 + rnd() * 0.55
        if (x1 - x - w < 0.3) w = x1 - x
        const h = Math.min(H, top(x + w / 2) - y)
        if (h > 0.05) box(w - 0.018, h - 0.018, d + rnd() * 0.05, x + w / 2, y + h / 2, d / 2, G())
        x += w
      }
    }
    if (in_) {
      run(l, m - in_)
      run(m + in_, r)
    } else run(l, r)
  }
  for (let i = 0; i < 13; i++) {
    const t = (Math.PI * (i + 0.5)) / 13
    box(
      0.4,
      (Math.PI * (R + 0.2)) / 13 - 0.012,
      d + 0.09,
      m + Math.cos(t) * (R + 0.2),
      s + Math.sin(t) * (R + 0.2),
      d / 2,
      G(),
      t
    )
  } // stones of the arch
  const L = Math.hypot(r - l, b - a) + 0.24
  box(L, 0.13, d + 0.2, (l + r) / 2, (a + b) / 2 + 0.05, d / 2, [0.2, 0.198, 0.19], Math.atan2(b - a, r - l)) // coping
  const N = 16,
    w = (2 * R) / N
  for (let i = 0; i < N; i++) {
    const x = -R + (i + 0.5) * w,
      h = s + Math.sqrt(Math.max(0, R * R - x * x)),
      v = 0.6 + rnd() * 0.5
    box(w - 0.012, h, 0.05, m + x, h / 2, 0.115, [0.105 * v, 0.05 * v, 0.024 * v])
  } // boards
  const I = [0.02, 0.02, 0.022]
  box(0.022, s + R, 0.03, m, (s + R) / 2, 0.145, I)
  for (const k of [-1, 1])
    for (const y of [0.45, s - 0.05]) {
      box(R * 0.82, 0.07, 0.02, m + k * R * 0.59, y, 0.15, I)
      box(0.11, 0.11, 0.02, m + k * R * 0.2, y, 0.15, I, Math.PI / 4)
    }
  for (const k of [-1, 1]) box(0.03, 0.2, 0.06, m + k * 0.1, 1.1, 0.17, I)
  box(2 * R + 0.5, 0.12, d + 0.35, m, 0.0, d / 2 + 0.1, [0.21, 0.205, 0.2]) // doorstep
  return mergeGeometries(P)
}
// towards Tuomiokirkonkatu, and the lower one towards the church
export const stoneGate = () => {
  const at = (g, x, y, z, a) => g.rotateY(a).translate(x, y, z),
    m = new THREE.Mesh(
      mergeGeometries([
        at(
          stoneFront({ l: -2.36, r: 2.36, a: 3.14, b: 5.78, m: 0.05, R: 1.25, s: 1.7 }),
          354.56,
          95.2,
          -441.15,
          -1.4228
        ),
        at(stoneFront({ l: -2.42, r: 2.42, a: 2.62, b: 2.62, m: 0, R: 0.9, s: 1.2 }), 359.25, 96.76, -441.75, 1.7188)
      ]),
      propMat({ r: 0.86, m: 0 })
    )
  m.name = 'gate of the cathedral'
  m.receiveShadow = true
  m.matrixAutoUpdate = false
  return m
}
