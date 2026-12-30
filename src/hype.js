import * as THREE from 'three'
import { Geo, mesh, COL } from './parkkit.js'
import { at } from './tornadocourse.js'
import { Rider } from './ridekit.js'
// Hype in Särkänniemi: a train that is shot forwards up a tower, falls back through the station, is shot backwards and forwards again over the top, down the other tower, round a wide loop and home.
// Place and size: the aerial photograph of 2025 and the hall in the city model; the shape is read from two photographs in Wikimedia Commons. s runs along the hall (towards the east), l across it, y above the ground.
const { sin, cos, PI, hypot, min, max, abs, floor, ceil, round, sqrt, exp } = Math,
  V3 = THREE.Vector3,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  sm = (t) => {
    t = cl(t)
    return t * t * (3 - 2 * t)
  }
const O = [-825, 98.35, -865],
  D = [0.9966, 0.0824],
  N = 6,
  GAP = 1.62,
  half = ((N - 1) * GAP) / 2,
  LANE = -2.3,
  UP = 26,
  DOWN = -25,
  DIVE = 3.2,
  RY = 0.8,
  G = 9.81
export const HALL = [
  [-805.6, -857.3],
  [-804.6, -868.6],
  [-844.5, -871.9],
  [-845, -865.6],
  [-839, -865.1],
  [-839.4, -860.1]
]
export const loc = (s, l) => [O[0] + D[0] * s - D[1] * l, O[2] + D[1] * s + D[0] * l],
  sl = (x, z) => [(x - O[0]) * D[0] + (z - O[2]) * D[1], -(x - O[0]) * D[1] + (z - O[2]) * D[0]]
const RED = [0.46, 0.028, 0.022],
  WHT = [0.6, 0.62, 0.63],
  BLK = [0.028, 0.029, 0.031]
function course() {
  const K = [],
    q = (s, y, l, r) => K.push([s, y, l, r]) // r: turned round the track, in half turns
  for (let s = -16; s <= 10; s += 4) q(s, RY, LANE, 0)
  for (let i = 0; i <= 7; i++) {
    const a = (i / 7) * (PI / 2)
    q(13 + 13 * sin(a), RY + 13 * (1 - cos(a)), LANE, 0)
  }
  for (const [y, r] of [
    [17, 0.08],
    [20, 0.3],
    [24, 0.62],
    [28, 0.92],
    [32, 1]
  ])
    q(UP, y, LANE, r)
  const T = [
      [25.6, 36.5],
      [23.6, 40],
      [20, 42.4],
      [15, 43.8],
      [10, 44.9],
      [4.6, 45.5],
      [-1, 44.7],
      [-5, 43.4],
      [-9, 42.2],
      [-14, 41.6],
      [-18.5, 41],
      [-22, 39],
      [-24.2, 35.8]
    ],
    R = [1, 1, 1, 1.05, 1.35, 1.95, 2.6, 2.93, 3, 3, 3, 3, 3]
  T.forEach(([s, y], i) => q(s, y, LANE + (DIVE - LANE) * sm((UP - s) / 46), R[i]))
  for (const [y, r] of [
    [32, 3],
    [28, 3.15],
    [24, 3.5],
    [20, 3.85],
    [17, 4]
  ])
    q(DOWN, y, DIVE, r)
  for (let i = 1; i <= 6; i++) {
    const a = (i / 6) * (PI / 2)
    q(-13.8 - 11.2 * cos(a), 17 - 11.2 * sin(a), DIVE, 4)
  }
  for (const [s, y, l, r] of [
    [-7, 6.3, 3.2, 4],
    [-1.3, 8.2, 3.1, 4],
    [3, 12, 2.9, 4],
    [5.3, 17, 2.6, 4.08],
    [5.2, 21.5, 2.2, 4.3],
    [2.5, 26.5, 1.6, 4.62],
    [-2.5, 30, 0.9, 4.88],
    [-8, 31.6, 0.3, 5],
    [-14, 32.1, -0.3, 5],
    [-20, 31.3, -0.9, 5],
    [-26, 29, -1.4, 5.1],
    [-31, 25, -1.8, 5.38],
    [-34, 20, -2.1, 5.7],
    [-34.2, 15, -2.25, 5.94],
    [-32.3, 10, -2.3, 6],
    [-28.5, 5.6, -2.3, 6],
    [-23, 2.4, -2.3, 6]
  ])
    q(s, y, l, r)
  const C = new THREE.CatmullRomCurve3(
    K.map(([s, y, l]) => {
      const [x, z] = loc(s, l)
      return new V3(x, O[1] + y, z)
    }),
    true,
    'centripetal'
  )
  C.arcLengthDivisions = 4000
  const L0 = C.getLength(),
    n = floor(L0 / 0.5),
    P0 = [],
    r0 = []
  for (let i = 0; i < n; i++) {
    const u = C.getUtoTmapping(i / n),
      k = u * K.length,
      a = floor(k) % K.length,
      b = a + 1 === K.length ? null : K[a + 1]
    P0.push(C.getPoint(u))
    r0.push(K[a][3] + ((b ? b[3] : 6) - K[a][3]) * (k - floor(k)))
  }
  let P = P0,
    r = r0
  for (let k = 0; k < 10; k++) {
    const Q = P,
      w = r
    P = Q.map((p, i) =>
      new V3()
        .addScaledVector(Q[(i + n - 1) % n], 0.25)
        .addScaledVector(p, 0.5)
        .addScaledVector(Q[(i + 1) % n], 0.25)
    )
    r = w.map((v, i) => (i && i < n - 1 ? w[i - 1] * 0.25 + v * 0.5 + w[i + 1] * 0.25 : v))
  }
  let L = 0
  for (let i = 0; i < n; i++) L += P[i].distanceTo(P[(i + 1) % n])
  const ds = L / n
  {
    const [x, z] = loc(0, LANE)
    let b = 0,
      d = 1e9
    P.forEach((p, i) => {
      const e = hypot(p.x - x, p.z - z) + abs(p.y - O[1] - RY) * 3
      if (e < d) {
        d = e
        b = i
      }
    })
    P = P.slice(b).concat(P.slice(0, b))
    r = r.slice(b).concat(r.slice(0, b))
  }
  const T_ = P.map((_, i) =>
      P[(i + 1) % n]
        .clone()
        .sub(P[(i + n - 1) % n])
        .normalize()
    ),
    X = new V3(-D[1], 0, D[0]),
    U = T_.map((t, i) => {
      const m = new V3().crossVectors(X, t).normalize(),
        b = new V3().crossVectors(t, m),
        a = r[i] * PI
      return m.multiplyScalar(cos(a)).addScaledVector(b, sin(a)).normalize()
    }),
    Rr = P.map((_, i) => new V3().crossVectors(T_[i], U[i]).normalize())
  return { P, T: T_, U, R: Rr, n, ds, L }
}
export class Hype {
  constructor(o) {
    Object.assign(this, o)
    this.r = { s: 0, v: 0 }
    this.st = 'load'
    this.t = 14
    this.o = { p: new V3(), t: new V3(), u: new V3(), r: new V3() }
    this.go_ = 0
    this.gs = []
  }
  h(x, z) {
    return this.W.height(x, z)
  }
  async build(pause) {
    this.c = course()
    await pause()
    const c = this.c,
      P = this.P,
      A = new Geo(O),
      B = new Geo(O)
    this.track(A, 1)
    await pause()
    this.track(B, 0)
    this.towers(A, B)
    await pause()
    this.hall(A, B)
    this.near = mesh(P, A.build(), 1, O, { far: 330 })
    await pause()
    const f = B.build()
    this.far = mesh(P, f, 1, O, { far: 2600 })
    this.far.castShadow = false
    this.near.castShadow = false
    this.cast = mesh(P, f, 1, O, { far: 330 })
    this.cast.layers.set(1)
    this.cast.receiveShadow = false
    this.train = mesh(P, this.car(), N, null, { far: 900 })
    this.nose = mesh(P, this.front(), 1, null, { far: 900 })
    this.group = new THREE.Group()
    this.group.name = 'hype'
    this.group.add(this.near, this.far, this.cast, this.train, this.nose)
    this.scene.add(this.group)
    this.solid()
    this.place()
    const a = loc(0, 3),
      park = this.park
    this.ride = new Rider(park, {
      name: 'Hype',
      text: 'Forwards, backwards and forwards again, then slowly over the top.',
      body: 'horns',
      D: 17,
      side: 0.35,
      tilt: -0.1,
      near: (p) => {
        const [s, l] = sl(p.x, p.z)
        return abs(s) < 13 && l > -1.4 && l < 5.8 && abs(p.y - this.fy) < 1.2
      },
      out: [...loc(8.8, 2.4), Math.atan2(D[1], -D[0])],
      oy: this.fy + 1,
      open: () => this.st === 'load',
      wait: () => max(2, 40 - this.go_),
      go: () => {
        this.t = cl(this.t, 4, 5)
      },
      off: () => {
        this.t = max(this.t, 6)
      },
      frame: (M) => {
        const o = at(c, this.r.s + half, this.o)
        M.makeBasis(o.r, o.u, o.t.clone().negate()).setPosition(
          o.p.x + o.u.x * 1.62 - o.r.x * 0.36 + o.t.x * 0.1,
          o.p.y + o.u.y * 1.62 - o.r.y * 0.36 + o.t.y * 0.1,
          o.p.z + o.u.z * 1.62 - o.r.z * 0.36 + o.t.z * 0.1
        )
      },
      mid: (v) => {
        const o = at(c, this.r.s, this.o)
        v.copy(o.p).addScaledVector(o.u, 0.8)
      },
      hush: () => this.quiet()
    })
    void a
  }
  // ---- two rails over a thick spine, tied every metre
  track(g, fine) {
    const c = this.c,
      w = 0.52,
      S = fine ? 2 : 5,
      pt = (i, r, u) => {
        const k = ((i % c.n) + c.n) % c.n,
          p = c.P[k],
          R = c.R[k],
          U = c.U[k]
        return [p.x + R.x * r + U.x * u, p.y + R.y * r + U.y * u, p.z + R.z * r + U.z * u]
      },
      col = RED
    for (const [r, u, q] of [
      [-w, 0, 0.07],
      [w, 0, 0.07],
      [0, -0.52, 0.19]
    ]) {
      const L = []
      for (let i = 0; i <= c.n + S - 1; i += S) L.push(pt(min(i, c.n), r, u))
      g.tube(L, q, fine ? (q > 0.1 ? 10 : 7) : 4, col)
    }
    for (let i = 0; i < c.n; i += fine ? 2 : 7)
      for (const s of [-1, 1]) g.rod(pt(i, s * 0.05, -0.42), pt(i, s * w, -0.02), fine ? 0.05 : 0.07, fine ? 5 : 3, col)
    if (fine)
      for (let i = -30; i < 26; i++) {
        const p = pt(i, 0, -0.12),
          t = c.T[(i + c.n) % c.n]
        g.box(0.34, 0.12, 0.42, p[0], p[1], p[2], [0.13, 0.13, 0.14], 0, Math.atan2(t.x, t.z))
      } // the row of magnets that shoots the train
  }
  towers(g, f) {
    const p3 = (s, y, l) => {
        const [x, z] = loc(s, l)
        return [x, O[1] + y, z]
      },
      foot = (s, l) => {
        const [x, z] = loc(s, l)
        return this.h(x, z) - O[1]
      },
      R = (a, b, r, n = 8, c = WHT) => {
        g.rod(a, b, r, n, c)
        f.rod(a, b, r * 1.15, 4, c)
      }
    this.feet = []
    const tower = (s0, s1, l0, l1, H, lo, hi, n) => {
      for (const s of [s0, s1])
        for (const l of [l0, l1]) {
          const y = foot(s, l),
            [x, z] = loc(s, l)
          R(p3(s, y - 0.8, l), p3(s, H, l), 0.2, 10)
          g.lathe(
            [
              [0.7, -0.5],
              [0.7, 0.25],
              [0, 0.25]
            ],
            10,
            x,
            O[1] + y,
            z,
            COL.concrete
          )
          this.feet.push([x, z, O[1] + y])
        }
      for (let k = 0; k <= n; k++) {
        const y = 1.8 + ((H - 2.2) * k) / n,
          y1 = 1.8 + ((H - 2.2) * (k + 1)) / n
        for (const l of [l0, l1]) {
          R(p3(s0, y, l), p3(s1, y, l), 0.12)
          if (k < n) k % 2 ? R(p3(s0, y, l), p3(s1, y1, l), 0.1, 6) : R(p3(s1, y, l), p3(s0, y1, l), 0.1, 6)
        }
        for (const s of [s0, s1]) {
          if (y < lo || y > hi) continue
          R(p3(s, y, l0), p3(s, y, l1), 0.12)
          if (k < n && y1 < hi) k % 2 ? R(p3(s, y, l0), p3(s, y1, l1), 0.1, 6) : R(p3(s, y, l1), p3(s, y1, l0), 0.1, 6)
        }
      }
    }
    tower(DOWN - 4.8, DOWN + 4.4, -6.2, 7, 34, 12.5, 26, 6)
    tower(UP - 4.8, UP + 4.6, -6.6, 2.4, 38, 9, 36, 6)
    const c = this.c,
      near = (s, y, l) => {
        const [x, z] = loc(s, l)
        let b = 0,
          d = 1e9
        c.P.forEach((p, i) => {
          const e = hypot(p.x - x, p.y - O[1] - y, p.z - z)
          if (e < d) {
            d = e
            b = i
          }
        })
        const p = c.P[b],
          u = c.U[b]
        return [p.x - u.x * 0.55, p.y - u.y * 0.55, p.z - u.z * 0.55]
      },
      arm = (a, t, r = 0.14) => R(a, near(...t), r)
    // short arms from the towers to the track, the long struts under the top and the frame that holds the loop
    for (const y of [10, 18.5, 27, 34]) {
      arm(p3(UP + 4.6, y, 2.4), [UP, y, LANE])
      arm(p3(UP + 4.6, y, -6.6), [UP, y, LANE])
    }
    for (const y of [14, 20, 25.5, 32]) {
      arm(p3(DOWN - 4.8, y, 7), [DOWN, y, DIVE])
      arm(p3(DOWN + 4.4, y, 7), [DOWN, y, DIVE])
    }
    for (const l of [-6.2, 7]) {
      arm(p3(DOWN + 4.4, 34, l), [-9.5, 42.2, 1.4], 0.17)
      arm(p3(DOWN - 4.8, 30, l), [-21, 39.6, 2.6], 0.15)
      arm(p3(DOWN - 4.8, 25.5, l), [-31, 25, -1.8])
      arm(p3(DOWN + 4.4, 31, l), [-17, 31.8, -0.6])
    }
    for (const l of [-6.6, 2.4]) {
      arm(p3(UP - 4.8, 38, l), [15.5, 43.7, -1.6], 0.17)
      arm(p3(UP + 4.6, 36, l), [24.6, 38.6, -2.2], 0.15)
    }
    arm(p3(DOWN - 4.8, 12.5, -6.2), [-33.6, 12.5, -2.3])
    {
      const top = [7.6, 17.5, 2.6],
        t = p3(...top)
      arm(t, [5.3, 17.5, 2.6], 0.17)
      for (const [s, l] of [
        [10.5, 10.4],
        [12, -8.4],
        [16.5, 8.6]
      ]) {
        const y = foot(s, l),
          [x, z] = loc(s, l)
        R(p3(s, y - 0.6, l), t, 0.17, 10)
        g.lathe(
          [
            [0.55, -0.4],
            [0.55, 0.25],
            [0, 0.25]
          ],
          10,
          x,
          O[1] + y,
          z,
          COL.concrete
        )
        this.feet.push([x, z, O[1] + y])
      }
    }
    for (const s of [-12, -2]) {
      const l = 3.2,
        u = near(s, s < -5 ? 5.9 : 7.9, l),
        [x, z] = loc(s, l)
      R([x, O[1] + 4.6, z], u, 0.16, 8)
    }
  }
  // ---- the black hall over the launch track: a long wall with the name, a flat roof on posts, the platform and its steps
  hall(g, f) {
    const a = Math.atan2(-D[1], D[0]),
      B = (w, h, d, s, l, y, c, e = 0, both = false) => {
        const [x, z] = loc(s, l)
        g.box(w, h, d, x, O[1] + y, z, c, e, a)
        if (both) f.box(w, h, d, x, O[1] + y, z, c, 0, a)
      },
      R = (s, l, y, s1, l1, y1, r, n, c, e) => {
        const p = loc(s, l),
          q = loc(s1, l1)
        g.rod([p[0], O[1] + y, p[1]], [q[0], O[1] + y1, q[1]], r, n, c, e)
      }
    const S0 = -19.6,
      S1 = 17.6,
      L0 = -5.2,
      L1 = 5.9,
      YR = 4.5,
      FL = (this.fl = RY + 0.42)
    this.fy = O[1] + FL
    const roof = [0.075, 0.078, 0.083]
    B(S1 - S0 + 0.6, 0.18, L1 - L0 + 0.8, (S0 + S1) / 2, (L0 + L1) / 2, YR + 0.1, roof, 0, true)
    for (let s = S0 + 0.4; s < S1; s += 1.15)
      B(0.05, 0.05, L1 - L0 + 0.7, s, (L0 + L1) / 2, YR + 0.215, [0.11, 0.113, 0.12])
    for (const l of [L0 - 0.36, L1 + 0.36]) B(S1 - S0 + 0.6, 0.34, 0.06, (S0 + S1) / 2, l, YR + 0.02, RED)
    B(S1 - S0, 0.06, L1 - L0, (S0 + S1) / 2, (L0 + L1) / 2, YR - 0.02, [0.2, 0.2, 0.19])
    // the wall of black boards towards the yard, open where the steps are
    const gs = (this.gs_ = 8.8),
      wall = (s0, s1) => {
        const n = round((s1 - s0) / 0.3)
        for (let i = 0; i < n; i++) {
          const s = s0 + ((i + 0.5) * (s1 - s0)) / n,
            k = 0.8 + 0.5 * abs(sin(i * 12.9 + s))
          B(
            (s1 - s0) / n - 0.018,
            YR + 1,
            0.07,
            s,
            L1,
            (YR - 1) / 2,
            BLK.map((v) => v * k)
          )
        }
        const [x, z] = loc((s0 + s1) / 2, L1 - 0.03)
        f.box(s1 - s0, YR + 1, 0.08, x, O[1] + (YR - 1) / 2, z, BLK, 0, a)
        B(s1 - s0, YR + 1, 0.03, (s0 + s1) / 2, L1 - 0.06, (YR - 1) / 2, [0.02, 0.02, 0.021])
      }
    wall(S0, gs - 1.7)
    wall(gs + 1.7, S1)
    for (let s = S0 + 0.3; s <= S1; s += (S1 - S0 - 0.6) / 7) {
      R(s, L0, -0.6, s, L0, YR, 0.1, 8, BLK)
      R(s, L0, YR - 0.25, s, L1, YR - 0.25, 0.07, 6, [0.1, 0.1, 0.1])
    }
    for (const s of [-15, -10, -5, 0, 5, 10, 15])
      for (const l of [-3.6, 2.6]) B(1.3, 0.05, 0.14, s, l, YR - 0.09, [1.3, 1.2, 1], 1.5)
    // platform
    const p0 = -13,
      p1 = 13,
      l0 = LANE + 1.12,
      l1 = L1 - 0.1
    B(p1 - p0, 0.24, l1 - l0, 0, (l0 + l1) / 2, FL - 0.12, [0.24, 0.24, 0.235])
    B(p1 - p0, FL + 0.9, 0.1, 0, l0 + 0.05, FL / 2 - 0.5, COL.concrete)
    for (const s of [p0, p1]) B(0.1, FL + 0.9, l1 - l0, s, (l0 + l1) / 2, FL / 2 - 0.5, COL.concrete)
    B(p1 - p0, 0.012, 0.12, 0, l0 + 0.3, FL + 0.007, COL.yellow)
    const fence = (s0, m0, s1, m1, c) => {
      const n = max(1, round(hypot(s1 - s0, m1 - m0) / 1.62))
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n,
          m = m0 + ((m1 - m0) * i) / n
        R(s, m, FL, s, m, FL + 1.08, 0.028, 6, c)
      }
      for (const h of [1.08, 0.6, 0.18]) R(s0, m0, FL + h, s1, m1, FL + h, h > 1 ? 0.026 : 0.016, 6, c)
    }
    fence(-half - 0.8, l0 + 0.45, half + 0.8, l0 + 0.45, RED)
    fence(p0 + 0.05, l0 + 0.1, p0 + 0.05, l1, COL.steel)
    fence(p1 - 0.05, l0 + 0.1, p1 - 0.05, l1, COL.steel)
    fence(p0, l0 + 0.45, -half - 0.8, l0 + 0.45, COL.steel)
    fence(half + 0.8, l0 + 0.45, p1, l0 + 0.45, COL.steel)
    // the grey floor beside the track, the desk, the steps
    B(S1 - S0, 0.1, 2.6, (S0 + S1) / 2, L0 + 1.5, 0.06, [0.17, 0.17, 0.165])
    B(1.4, 1.02, 0.55, -10.5, 4.6, FL + 0.51, RED)
    B(1.46, 0.05, 0.62, -10.5, 4.6, FL + 1.04, COL.steel)
    B(0.6, 0.36, 0.05, -10.7, 4.75, FL + 1.26, [0.05, 0.12, 0.2], 0.8)
    const [x, z] = loc(gs, L1 + 2.4),
      gy = this.h(x, z) - O[1],
      n = max(3, ceil((FL - gy) / 0.165))
    this.stair = [n * 0.31, O[1] + gy]
    for (let i = 1; i < n; i++)
      B(3.2, 0.5, 0.33, gs, L1 + i * 0.31 - 0.15, FL - (i * (FL - gy)) / n - 0.25, [0.4, 0.39, 0.37])
    for (const s of [-1.65, 1.65]) {
      const e = n * 0.31
      R(gs + s, L1, FL + 1, gs + s, L1 + e, gy + 1, 0.026, 6, COL.steel)
      R(gs + s, L1, FL, gs + s, L1, FL + 1, 0.026, 6, COL.steel)
      R(gs + s, L1 + e, gy, gs + s, L1 + e, gy + 1, 0.026, 6, COL.steel)
    }
    this.board = { y: O[1] + 3.25, s: -4, l: L1 + 0.09, a }
  }
  solid() {
    const W = this.W,
      S = W.solid,
      y = this.fy,
      l0 = LANE + 1.12,
      dk = (s0, s1, a, b, y0, y1) => {
        const P = [loc(s0, a), loc(s1, a), loc(s1, b), loc(s0, b)],
          [x, z] = P[0],
          [X, Z] = P[1],
          [u, v] = P[3],
          d = (X - x) * (v - z) - (u - x) * (Z - z),
          e = y1 - y0,
          A = (-e * (Z - z)) / d,
          C = (e * (X - x)) / d
        W.addDeck([A, C, y0 - A * x - C * z, ...P.flat()])
      }
    dk(-13, 13, l0, 5.9, y, y)
    dk(this.gs_ - 1.6, this.gs_ + 1.6, 5.85, 5.9 + this.stair[0], y, this.stair[1])
    if (!S?.line) return
    const ln = (k, s0, a, s1, b, lo = -0.4, hi = 1.1) => {
      const p = loc(s0, a),
        q = loc(s1, b)
      S.line(k, ...p, ...q, y + lo, y + lo, y + hi, y + hi, 0.06)
    }
    ln(0, -13, l0 + 0.45, 13, l0 + 0.45)
    for (const s of [-13, 13]) ln(0, s, l0, s, 5.9)
    ln(1, -19.6, 5.9, this.gs_ - 1.7, 5.9, -2.6, 3)
    ln(1, this.gs_ + 1.7, 5.9, 17.6, 5.9, -2.6, 3)
    ln(0, -19, -4.9, 17.4, -4.9, -2, 0.2)
    for (const s of [-19.4, 17.4]) ln(0, s, -4.9, s, 5.9, -2, 0.2)
    for (const s of [-1.65, 1.65]) {
      const p = loc(this.gs_ + s, 5.9),
        q = loc(this.gs_ + s, 5.9 + this.stair[0])
      S.line(0, ...p, ...q, y - 1, this.stair[1] - 1, y + 1, this.stair[1] + 1, 0.04)
    }
    for (const [x, z, Y] of this.feet) S.add(2, x, z, 0, 0, 0, 0.45, Y - 0.5, Y + 5)
  }
  // one row: x right, y up, ahead is -z, 0 between the rails
  car() {
    const g = new Geo(),
      red = [0.5, 0.03, 0.025],
      c = [0.05, 0.052, 0.058]
    for (const s of [-1, 1])
      for (const z of [-0.42, 0.42]) {
        g.lathe(
          [
            [0.02, -0.04],
            [0.12, -0.04],
            [0.12, 0.04],
            [0.02, 0.04]
          ],
          10,
          s * 0.52,
          0.19,
          z,
          [0.09, 0.09, 0.09]
        )
        g.box(0.1, 0.4, 0.22, s * 0.67, 0.05, z, c)
      }
    g.box(1.5, 0.1, 1.5, 0, 0.36, 0, c)
    for (const s of [-1, 1]) {
      g.hull([s * 0.79, 0.55, 0], [0.04, 0.02 * s, 0], [0, 0.22, 0], [0, 0, 0.79], red)
      g.box(0.03, 0.06, 1.5, s * 0.83, 0.52, 0, [0.7, 0.7, 0.7])
      const x = s * 0.36
      g.hull([x, 0.62, 0.1], [0.25, 0, 0], [0, 0.12, 0], [0, 0, 0.3], c)
      g.hull([x, 1.12, 0.46], [0.25, 0, 0], [0, 0.52, 0.09], [0, -0.01, 0.07], c)
      g.hull([x, 1.62, 0.56], [0.15, 0, 0], [0, 0.17, 0.02], [0, 0, 0.06], red)
      for (const q of [-1, 1]) g.hull([x + q * 0.235, 1.25, 0.36], [0.03, 0, 0], [0, 0.34, 0.05], [0, 0, 0.09], red)
      g.tube(
        [
          [x - 0.24, 0.62, -0.02],
          [x - 0.22, 0.98, -0.14],
          [x + 0.22, 0.98, -0.14],
          [x + 0.24, 0.62, -0.02]
        ],
        0.026,
        7,
        COL.steel
      )
      g.box(0.36, 0.12, 0.13, x, 0.93, -0.08, c)
    }
    g.box(1.4, 0.5, 0.06, 0, 0.62, -0.72, c)
    return g.build()
  }
  front() {
    const g = new Geo(),
      red = [0.5, 0.03, 0.025],
      c = [0.04, 0.042, 0.048],
      P = [
        [0.8, 0.34, -0.75],
        [0.74, 0.3, -1.25],
        [0.5, 0.3, -1.6]
      ],
      Q = [
        [0.8, 0.86, -0.75],
        [0.7, 0.72, -1.22],
        [0.44, 0.5, -1.62]
      ]
    for (let i = 0; i < 2; i++) {
      const a = P[i],
        b = P[i + 1],
        p = Q[i],
        q = Q[i + 1],
        m = (v) => [-v[0], v[1], v[2]]
      g.quad(a, b, q, p, red, 0, true)
      g.quad(m(b), m(a), m(p), m(q), red, 0, true)
      g.quad(p, q, m(q), m(p), i ? c : red, 0, true)
      g.quad(b, a, m(a), m(b), c, 0, true)
    }
    g.quad(P[2], [-P[2][0], P[2][1], P[2][2]], [-Q[2][0], Q[2][1], Q[2][2]], Q[2], c, 0, true)
    for (const s of [-1, 1]) g.box(0.2, 0.07, 0.04, s * 0.3, 0.42, -1.63, [1.6, 1.5, 1.3], 2.2)
    return g.build()
  }
  place() {
    const m = (this.m_ ||= new THREE.Matrix4()),
      o = this.o
    for (let k = 0; k < N; k++) {
      at(this.c, this.r.s + half - k * GAP, o)
      m.makeBasis(o.r, o.u, o.t.clone().negate()).setPosition(o.p)
      this.train.setMatrixAt(k, m)
      if (!k) {
        this.nose.setMatrixAt(0, m)
        this.nose.instanceMatrix.needsUpdate = true
      }
    }
    this.train.instanceMatrix.needsUpdate = true
  }
  guests() {
    const F = this.folk?.()
    if (!F?.still) return
    if (this.gl !== F.still) {
      this.gl = F.still
      this.gs = []
      for (let k = 0; k < N; k++)
        for (const x of [-0.36, 0.36]) {
          if (k === 4 && x > 0) continue
          const c = {
            x: 0,
            y: -900,
            z: 0,
            a: 0,
            k_: k,
            lx: x,
            clip: 'sit',
            ph0: (k * 0.17 + x + 1) % 0.45,
            still: true,
            bench: true,
            terr: true
          }
          c.mx = (c, m) => {
            const o = (this.og ||= { p: new V3(), t: new V3(), u: new V3(), r: new V3() }),
              s = c.s,
              w = c.w
            at(this.c, this.r.s + half - k * GAP, o)
            for (let i = 0; i < 3; i++) {
              const K = 'xyz'[i]
              m[i] = -o.r[K] * w
              m[4 + i] = o.u[K] * s
              m[8 + i] = o.t[K] * w
              m[12 + i] = o.p[K] + o.r[K] * x + o.u[K] * 0.3 - o.t[K] * 0.06
            }
            m[3] = m[7] = m[11] = 0
            m[15] = 1
          }
          this.gs.push(c)
        }
      F.still.push(...this.gs)
    }
    const o = this.o,
      e = this.park.eyeAt
    for (const c of this.gs) {
      at(this.c, this.r.s + half - c.k_ * GAP, o)
      const mine = this.ride.me && !this.ride.view && c.k_ === 0 && c.lx < 0
      c.x = o.p.x + o.r.x * c.lx
      c.y = (mine ? -900 : 0) + o.p.y + o.u.y * 0.3
      c.z = o.p.z + o.r.z * c.lx
      if (e && hypot(c.x - e.x, c.z - e.z) > 110) c.x = 1e6
      c.a = Math.atan2(-o.t.x, -o.t.z)
    }
  }
  // the magnets push only on the straight track; ph 1 forwards, 2 backwards, 3 forwards with full power, 4 home: they brake
  move(dt) {
    const r = this.r,
      c = this.c,
      W0 = -15.5,
      W1 = 13
    let a = 0
    for (let k = 0; k < N; k++) a -= c.T[((floor((r.s + half - k * GAP) / c.ds) % c.n) + c.n) % c.n].y
    a = (a * G) / N - Math.sign(r.v) * (0.05 + 0.0005 * r.v * r.v)
    const s = r.s > c.L / 2 ? r.s - c.L : r.s,
      on = s > W0 && s < W1
    if (this.ph === 1) {
      if (on) a += 6.2
      if (r.v < -0.2) this.ph = 2
    } else if (this.ph === 2) {
      if (on) a -= 6.4
      if (r.v > 0.2 && s < W0) this.ph = 3
    } else if (this.ph === 3) {
      if (on && r.v < 30.7) a += 9
      if (r.s > c.L * 0.35 && r.s < c.L * 0.8) this.ph = 4
    } else if (on && this.ph === 4) {
      if (abs(r.v) > 2.2) a -= Math.sign(r.v) * 9.4
      else {
        const d = -s
        r.v += (cl(d * 0.9, -1.8, 1.8) - r.v) * min(1, dt * 5)
        a = 0
        if (abs(d) < 0.03 && abs(r.v) < 0.08) {
          r.s = 0
          r.v = 0
          return true
        }
      }
    }
    if (this.ph === 3 && !on && r.s < c.L * 0.35 && r.s > 40 && r.v < 3.6) r.v = 3.6
    r.v += a * dt
    r.s = (r.s + r.v * dt + c.L) % c.L
    return false
  }
  update(dt) {
    const shut = this.S.snow
    if (this.st === 'load') {
      if (!shut) this.t -= dt
      if (this.t <= 0 && !shut) {
        this.st = 'go'
        this.ph = 1
        this.go_ = 0
        this.r.s = 0
        this.r.v = 0
        this.park.sound?.bell?.(this.ear() * 0.05, [660, 990])
      }
    } else {
      this.go_ += dt
      const k = min(14, ceil(dt * 160))
      for (let i = 0; i < k; i++)
        if (this.move(dt / k)) {
          this.st = 'load'
          this.t = 18
          this.time = this.go_
          break
        }
    }
    this.place()
    this.guests()
    this.ride.tick()
    this.noise(dt)
  }
  ear() {
    const p = this.S.p
    return this.ride.me ? 1 : cl(1 - hypot(p.x - O[0], p.z - O[2]) / 110)
  }
  noise() {
    const s = this.park.sound
    if (!s?.lp) return
    const v = abs(this.r.v),
      o = at(this.c, this.r.s, this.o),
      d = o.p.distanceTo(this.S.p),
      go = this.st === 'go',
      me = this.ride.me && !this.ride.view,
      pos = [o.p.x, o.p.y, o.p.z]
    s.loop('hyp_in', 'tram_roll', go && me ? cl(0.1 + v / 28, 0, 0.8) : 0, {
      rate: cl(0.6 + v / 17, 0.5, 2.1),
      cut: 700 + v * 240,
      fade: 0.2
    })
    s.loop('hyp_air', 'wind_trees', go && me ? cl((v / 22) ** 1.5) : 0, {
      rate: 0.8 + v / 32,
      cut: 900 + v * 320,
      fade: 0.25
    })
    s.loop('hyp_out', 'tram_roll', go && !me && d < 240 ? 0.9 * cl(v / 18) : 0, {
      pos,
      ref: 15,
      roll: 1.1,
      rate: cl(0.6 + v / 16, 0.5, 2),
      cut: 6000,
      fade: 0.2
    })
    s.loop('hyp_cry', 'crowd_square', go && v > 8 && d < 190 ? (me ? 0.45 : 0.8) : 0, {
      pos: me ? undefined : pos,
      ref: 14,
      roll: 1,
      rate: 1.6,
      fade: 0.35
    })
  }
  quiet() {
    const s = this.park.sound
    if (s?.lp)
      for (const [i, k] of [
        ['hyp_in', 'tram_roll'],
        ['hyp_air', 'wind_trees']
      ])
        s.loop(i, k, 0, { fade: 0.3 })
  }
  offer() {
    return this.ride?.offer()
  }
  show(d) {
    const e = this.park.eyeAt || this.S.p,
      q = hypot(e.x - O[0], e.z - O[2])
    this.near.visible = this.cast.visible = q < 260
    this.far.visible = q >= 260
    this.train.visible = this.nose.visible = q < 900
  }
}
void sqrt
void exp
