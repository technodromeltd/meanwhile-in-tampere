import * as THREE from 'three'
import { Geo, mesh, COL, sm } from './parkkit.js'
// The yard of the domestic animals at Koiramäki: sheep, two goats and a pony on the lawn between the houses. They graze, look up, and walk a few steps.
const { sin, cos, PI, hypot, min, max, abs, floor, atan2 } = Math,
  M4 = THREE.Matrix4,
  lerp = (a, b, t) => a + (b - a) * t
export const YARD = [
  [-1222.4, -609.6],
  [-1216.4, -611.6],
  [-1210.4, -609.6],
  [-1208.8, -604.2],
  [-1212.6, -600.4],
  [-1219.4, -600.2],
  [-1223.2, -604]
]
const noise = (x, y, z) =>
  sin(x * 31.7 + sin(z * 23.1) * 2) * sin(y * 29.3 + sin(x * 19.7) * 2) * sin(z * 33.1 + sin(y * 27.7) * 2)
// rough: how far the wool stands out; every point moves a little along its normal
const wool = (g, k0, a, f, shade) => {
  for (let i = k0; i < g.k; i++) {
    const p = i * 3,
      x = g.p[p] * f,
      y = g.p[p + 1] * f,
      z = g.p[p + 2] * f,
      q = noise(x, y, z),
      r = noise(x * 2.3 + 1, y * 2.3, z * 2.3)
    for (let k = 0; k < 3; k++) {
      g.p[p + k] += g.n[p + k] * a * (q + r * 0.5)
      g.n[p + k] += 0.55 * noise(x + k * 7, y + 3 * k, z * 1.3 + k)
    }
    const l = hypot(g.n[p], g.n[p + 1], g.n[p + 2]) || 1,
      c = 1 + shade * (q * 0.7 + r * 0.5) - 0.28 * max(0, -g.n[p + 1] / l)
    for (let k = 0; k < 3; k++) {
      g.n[p + k] /= l
      g.c[p + k] *= c
    }
  }
}
const K = {
  sheep: {
    n: 5,
    h: 0.5,
    w: 0.86,
    rough: 0.022,
    f: 1,
    shade: 0.35,
    body: [
      [0, 0.56, -0.56, 0.03],
      [0, 0.58, -0.52, 0.15],
      [0, 0.6, -0.42, 0.235],
      [0, 0.6, -0.25, 0.275],
      [0, 0.59, -0.05, 0.285],
      [0, 0.6, 0.16, 0.27],
      [0, 0.63, 0.32, 0.225],
      [0, 0.66, 0.42, 0.14],
      [0, 0.67, 0.47, 0.03]
    ],
    neck: [0, 0.68, 0.34],
    N: [
      [0, -0.06, -0.06, 0.12],
      [0, 0.03, 0.05, 0.155],
      [0, 0.13, 0.14, 0.125],
      [0, 0.22, 0.2, 0.095],
      [0, 0.26, 0.22, 0.03]
    ],
    head: [0, 0.23, 0.2],
    H: [
      [0, 0.03, -0.09, 0.02],
      [0, 0.035, -0.06, 0.07],
      [0, 0.03, 0.02, 0.082],
      [0, 0.0, 0.1, 0.064],
      [0, -0.035, 0.18, 0.048],
      [0, -0.055, 0.225, 0.038],
      [0, -0.06, 0.24, 0.01]
    ],
    leg: [0.115, 0.3, -0.34, 0.036, 0.021],
    col: [0.62, 0.57, 0.48],
    face: [0.56, 0.49, 0.41],
    down: 1.45,
    tuck: -0.55
  },
  goat: {
    n: 2,
    h: 0.58,
    w: 0.74,
    rough: 0.006,
    f: 1.6,
    shade: 0.25,
    body: [
      [0, 0.68, -0.52, 0.03],
      [0, 0.68, -0.48, 0.12],
      [0, 0.66, -0.36, 0.185],
      [0, 0.63, -0.15, 0.215],
      [0, 0.63, 0.06, 0.22],
      [0, 0.66, 0.24, 0.2],
      [0, 0.69, 0.36, 0.15],
      [0, 0.71, 0.42, 0.03]
    ],
    neck: [0, 0.74, 0.3],
    N: [
      [0, -0.05, -0.05, 0.1],
      [0, 0.05, 0.05, 0.115],
      [0, 0.18, 0.14, 0.082],
      [0, 0.3, 0.2, 0.066],
      [0, 0.34, 0.21, 0.02]
    ],
    head: [0, 0.31, 0.19],
    H: [
      [0, 0.03, -0.09, 0.015],
      [0, 0.04, -0.06, 0.055],
      [0, 0.03, 0.02, 0.066],
      [0, 0, 0.1, 0.05],
      [0, -0.03, 0.18, 0.038],
      [0, -0.045, 0.23, 0.032],
      [0, -0.05, 0.245, 0.01]
    ],
    leg: [0.1, 0.27, -0.36, 0.034, 0.018],
    col: [0.5, 0.42, 0.33],
    face: [0.46, 0.38, 0.3],
    horn: true,
    tail: 1,
    down: 1.62,
    tuck: -0.7
  },
  pony: {
    n: 1,
    h: 0.8,
    w: 0.8,
    rough: 0.0,
    f: 1,
    shade: 0.12,
    body: [
      [0, 0.98, -0.76, 0.05],
      [0, 0.98, -0.72, 0.17],
      [0, 0.96, -0.58, 0.275],
      [0, 0.92, -0.34, 0.31],
      [0, 0.88, -0.05, 0.325],
      [0, 0.89, 0.24, 0.315],
      [0, 0.93, 0.45, 0.27],
      [0, 0.97, 0.6, 0.18],
      [0, 0.98, 0.66, 0.05]
    ],
    neck: [0, 1.02, 0.42],
    N: [
      [0, -0.16, -0.06, 0.16],
      [0, -0.03, 0.08, 0.215],
      [0, 0.16, 0.24, 0.165],
      [0, 0.33, 0.36, 0.125],
      [0, 0.44, 0.43, 0.105],
      [0, 0.49, 0.45, 0.03]
    ],
    head: [0, 0.45, 0.42],
    H: [
      [0, 0.05, -0.12, 0.02],
      [0, 0.05, -0.08, 0.085],
      [0, 0.03, 0.02, 0.112],
      [0, -0.03, 0.14, 0.09],
      [0, -0.1, 0.28, 0.066],
      [0, -0.15, 0.37, 0.062],
      [0, -0.17, 0.41, 0.045],
      [0, -0.175, 0.42, 0.01]
    ],
    leg: [0.17, 0.42, -0.55, 0.062, 0.032],
    col: [0.3, 0.13, 0.055],
    face: [0.27, 0.115, 0.05],
    mane: [0.5, 0.36, 0.2],
    down: 1.72,
    tuck: -0.75
  }
}
const smooth = (P, n) => {
  const o = []
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[max(0, i - 1)],
      b = P[i],
      c = P[i + 1],
      d = P[min(P.length - 1, i + 2)]
    for (let k = 0; k < n; k++) {
      const t = k / n
      o.push(
        b.map(
          (_, j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)
        )
      )
    }
  }
  o.push(P[P.length - 1])
  return o
}
const pipe = (g, P, n, seg, col) => {
  const Q = smooth(P, n),
    k = g.k
  g.tube(
    Q.map((q) => [q[0], q[1], q[2]]),
    Q.map((q) => max(0.004, q[3])),
    seg,
    col
  )
  return k
}
function shapes(k) {
  const o = K[k],
    b = new Geo(),
    n = new Geo(),
    h = new Geo(),
    l = new Geo(),
    dark = [0.03, 0.026, 0.022]
  let q = pipe(b, o.body, o.rough > 0.01 ? 5 : 3, o.rough > 0.01 ? 30 : 20, o.col)
  if (o.rough) wool(b, q, o.rough, o.f, o.shade)
  q = pipe(n, o.N, 4, 18, o.col)
  if (o.rough) wool(n, q, o.rough * 0.8, o.f, o.shade)
  pipe(h, o.H, 3, 14, o.face)
  const [hx, , hz] = [o.H[2][3], 0, o.H[2][2]],
    y = o.H[2][1],
    r = o.H[2][3],
    e = o.H[o.H.length - 2]
  for (const s of [-1, 1]) {
    h.lathe(
      [
        [0, -0.012],
        [0.011, -0.006],
        [0.013, 0.004],
        [0.006, 0.013],
        [0, 0.014]
      ].map(([a, c]) => [a * r * 14, c * r * 14]),
      8,
      s * hx * 0.86,
      y + r * 0.32,
      hz + r * 0.62,
      [0.012, 0.01, 0.008]
    )
    h.hull(
      [s * e[3] * 0.55, e[1] + e[3] * 0.35, e[2] + e[3] * 0.35],
      [e[3] * 0.14, 0, 0],
      [0, e[3] * 0.2, 0],
      [0, 0, e[3] * 0.3],
      dark
    )
    if (k === 'pony') {
      h.tube(
        [
          [s * 0.05, y + r * 0.7, -0.07],
          [s * 0.066, y + r * 1.25, -0.07],
          [s * 0.06, y + r * 1.95, -0.05]
        ],
        [0.034, 0.03, 0.004],
        8,
        o.face
      )
    } else
      h.tube(
        [
          [s * hx * 0.75, y + r * 0.55, -0.03],
          [s * (hx + 0.055), y + r * 0.62, -0.04],
          [s * (hx + 0.115), y + r * 0.25, -0.045]
        ],
        [0.018, 0.027, 0.005],
        8,
        o.face
      )
    if (o.horn)
      h.tube(
        [
          [s * 0.026, y + r * 0.8, -0.01],
          [s * 0.035, y + r * 0.8 + 0.1, -0.035],
          [s * 0.05, y + r * 0.8 + 0.18, -0.1],
          [s * 0.07, y + r * 0.8 + 0.2, -0.18]
        ],
        [0.017, 0.015, 0.011, 0.004],
        8,
        [0.2, 0.17, 0.13]
      )
  }
  if (o.horn)
    h.tube(
      [
        [0, e[1] - 0.02, e[2] - 0.06],
        [0, e[1] - 0.09, e[2] - 0.075],
        [0, e[1] - 0.15, e[2] - 0.085]
      ],
      [0.02, 0.014, 0.003],
      7,
      [0.6, 0.55, 0.48]
    )
  if (o.mane) {
    for (let i = 0; i < 26; i++) {
      const t = i / 25,
        y0 = lerp(0.12, 0.5, t),
        z0 = lerp(-0.12, 0.3, t),
        d = 0.15 + 0.05 * sin(i * 5.3),
        s = i % 3 === 0 ? -1 : 1
      n.tube(
        [
          [0, y0 + 0.02, z0],
          [s * 0.07, y0 + 0.02, z0 - 0.01],
          [s * 0.125, y0 - d * 0.6, z0 - 0.02],
          [s * 0.14, y0 - d * 1.3, z0 - 0.01]
        ],
        [0.022, 0.026, 0.02, 0.004],
        5,
        o.mane
      )
    }
    h.tube(
      [
        [0, y + r * 1.05, -0.07],
        [0, y + r * 1.1, 0.02],
        [0.01, y + r * 0.8, 0.1]
      ],
      [0.035, 0.034, 0.006],
      7,
      o.mane
    )
    for (let i = 0; i < 9; i++) {
      const a = i - 4
      b.tube(
        [
          [a * 0.006, 1.03, -0.74],
          [a * 0.012, 0.97, -0.83],
          [a * 0.018, 0.7, -0.87 - 0.01 * abs(a)],
          [a * 0.02, 0.36 + 0.03 * abs(a), -0.85]
        ],
        [0.03, 0.034, 0.03, 0.005],
        6,
        o.mane
      )
    }
  } else
    b.tube(
      o.tail
        ? [
            [0, 0.76, -0.5],
            [0, 0.84, -0.55],
            [0, 0.88, -0.59]
          ]
        : [
            [0, 0.68, -0.53],
            [0, 0.6, -0.59],
            [0, 0.44, -0.58]
          ],
      o.tail ? [0.035, 0.03, 0.006] : [0.045, 0.05, 0.02],
      8,
      o.col
    )
  // a leg: the thigh, the knee, the hoof; its joint is at 0
  const [, , , R, r1] = o.leg,
    H = o.h,
    C = o.rough > 0.01 ? o.face : o.col
  l.tube(
    [
      [0, 0.06, 0],
      [0, -H * 0.12, 0.005],
      [0, -H * 0.42, 0.008],
      [0, -H * 0.5, 0.012],
      [0, -H * 0.58, 0.004],
      [0, -H * 0.84, -0.004],
      [0, -H * 0.92, 0.006]
    ],
    [R * 1.9, R * 1.7, R, R * 0.95, r1 * 1.15, r1, r1 * 1.2],
    10,
    C
  )
  l.tube(
    [
      [0, -H * 0.9, 0.006],
      [0, -H * 0.97, 0.016],
      [0, -H, 0.018]
    ],
    [r1 * 1.1, r1 * 1.45, r1 * 1.55],
    10,
    dark,
    0,
    true
  )
  return [b, n, h, l]
}
export class Zoo {
  constructor(f) {
    this.f = f
    this.W = f.W
    this.S = f.S
    this.L = []
    this.sp = []
  }
  build() {
    const f = this.f,
      G = new Geo([YARD[0][0], 117, YARD[0][1]]),
      y = (x, z) => this.W.ground(x, z, this.W.height(x, z) + 1)
    let q = 11
    const rn = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646
    this.y = y
    // round poles and three rails, a gate, a trough and hay
    for (let i = 0; i < YARD.length; i++) {
      const a = YARD[i],
        b = YARD[(i + 1) % YARD.length],
        L = hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.round(L / 1.9),
        P = []
      for (let k = 0; k <= n; k++) {
        const t = k / n,
          x = lerp(a[0], b[0], t),
          z = lerp(a[1], b[1], t),
          g = y(x, z)
        P.push([x, g, z])
        if (k < n) G.rod([x, g - 0.3, z], [x, g + 1.12, z], 0.055, 8, [0.2, 0.15, 0.1], 0, 0.05, true)
      }
      for (let k = 0; k < n; k++)
        for (const h of [0.32, 0.66, 1.0])
          G.rod(
            [P[k][0], P[k][1] + h, P[k][2]],
            [P[k + 1][0], P[k + 1][1] + h, P[k + 1][2]],
            0.034,
            7,
            [0.26, 0.2, 0.135]
          )
      f.W.solid?.add?.(
        3,
        (a[0] + b[0]) / 2,
        (a[1] + b[1]) / 2,
        atan2(-(b[1] - a[1]), b[0] - a[0]),
        L / 2,
        0.06,
        0.02,
        P[0][1] - 0.3,
        P[0][1] + 1.1
      )
    }
    {
      const x = -1219.6,
        z = -602.4,
        g = y(x, z)
      G.box(1.5, 0.3, 0.5, x, g + 0.32, z, [0.25, 0.18, 0.11])
      G.box(1.36, 0.03, 0.38, x, g + 0.44, z, [0.05, 0.075, 0.08])
      for (const s of [-0.55, 0.55]) G.box(0.1, 0.34, 0.5, x + s, g + 0.1, z, [0.2, 0.14, 0.09])
      const X = -1211.6,
        Z = -607.4,
        h = y(X, Z)
      for (let i = 0; i < 420; i++) {
        const a = rn() * 6.283,
          r = Math.sqrt(rn()) * 0.75,
          t = (1 - r / 0.85) * 0.5 * rn(),
          d = rn() * 6.283,
          u = 0.16 + rn() * 0.14,
          x0 = X + cos(a) * r,
          z0 = Z + sin(a) * r,
          C = [0.42 + rn() * 0.16, 0.32 + rn() * 0.12, 0.12 + rn() * 0.05]
        G.quad(
          [x0, h + t, z0],
          [x0 + cos(d) * u, h + t + 0.05 + rn() * 0.08, z0 + sin(d) * u],
          [x0 + cos(d) * u + 0.012, h + t + 0.06, z0 + sin(d) * u + 0.012],
          [x0 + 0.012, h + t + 0.012, z0 + 0.012],
          C,
          0,
          true
        )
      }
    }
    this.st = mesh(f.P, G.build(), 1, G.o, { far: 220 })
    f.scene.add(this.st)
    for (const k in K) {
      const o = K[k],
        [b, n, h, l] = shapes(k),
        N = o.n,
        m = [
          [b, N],
          [n, N],
          [h, N],
          [l, N * 4]
        ].map(([g, c]) => mesh(f.P, g.build(), c, null, { far: 95 }))
      for (const x of m) {
        x.frustumCulled = false
        f.scene.add(x)
      }
      const e = { o, m, L: [] }
      this.sp.push(e)
      for (let i = 0; i < N; i++) {
        const s = k === 'sheep' ? [1, 0.94, 1.05, 0.62, 0.9][i] : k === 'goat' ? [1, 0.82][i] : 1,
          t =
            k === 'sheep'
              ? [
                  [1, 1, 1],
                  [1.05, 1.04, 1.02],
                  [0.95, 0.93, 0.9],
                  [1.1, 1.08, 1.05],
                  [0.16, 0.125, 0.105]
                ][i]
              : k === 'goat'
                ? [
                    [1.35, 1.4, 1.5],
                    [0.55, 0.42, 0.34]
                  ][i]
                : [1, 1, 1]
        for (const [j, x] of m.entries())
          for (let c = 0; c < (j === 3 ? 4 : 1); c++) x.instanceColor.setXYZ(j === 3 ? i * 4 + c : i, ...t)
        const [x, z] = this.spot(rn)
        const a = { x, z, a: rn() * 6.28, s, st: 'graze', t: 2 + rn() * 9, d: 1, ph: rn() * 6, v: 0, i, y: y(x, z) }
        e.L.push(a)
        this.L.push(a)
      }
    }
    this.rn = rn
    this.show(false)
  }
  inYard(x, z, k = 0.75) {
    const c = [-1216, -605.6]
    x = c[0] + (x - c[0]) / k
    z = c[1] + (z - c[1]) / k
    let r = false
    for (let i = 0, j = YARD.length - 1; i < YARD.length; j = i++) {
      const a = YARD[i],
        b = YARD[j]
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) r = !r
    }
    return r
  }
  spot(rn) {
    for (let i = 0; i < 60; i++) {
      const x = -1223 + rn() * 14,
        z = -611.5 + rn() * 11.5
      if (
        this.inYard(x, z) &&
        hypot(x + 1219.6, z + 602.4) > 1.7 &&
        !this.L.some((b) => hypot((b.tx ?? b.x) - x, (b.tz ?? b.z) - z) < 1.9 || hypot(b.x - x, b.z - z) < 1.7)
      )
        return [x, z]
    }
    return [-1216, -605.6]
  }
  show(on) {
    if (this.on === on) return
    this.on = on
    for (const e of this.sp) for (const m of e.m) m.visible = on
  }
  update(dt, e) {
    const d = hypot(e.x + 1216, e.z + 605.6)
    this.st.visible = d < 220
    this.show(d < 95 && !this.S.snow)
    if (!this.on) return
    dt = min(dt, 0.1)
    const M = (this.M ||= new M4()),
      Q = (this.Q ||= new M4()),
      T = (this.T ||= new M4()),
      rn = this.rn,
      time = this.S.time
    for (const { o, m, L } of this.sp) {
      for (const a of L) {
        a.t -= dt
        if (a.st === 'walk') {
          const dx = a.tx - a.x,
            dz = a.tz - a.z,
            r = hypot(dx, dz),
            to = atan2(dx, dz)
          let q = to - a.a
          q -= Math.round(q / (2 * PI)) * 2 * PI
          a.a += max(-1.1 * dt, min(1.1 * dt, q))
          const go = abs(q) < 0.7 ? 0.48 : 0.12
          a.v += (go - a.v) * min(1, dt * 3)
          const nx = a.x + sin(a.a) * a.v * dt,
            nz = a.z + cos(a.a) * a.v * dt
          if (
            r < 0.25 ||
            a.t < 0 ||
            !this.inYard(nx, nz, 0.86) ||
            this.L.some(
              (b) => b !== a && hypot(b.x - nx, b.z - nz) < 1 && hypot(b.x - a.x, b.z - a.z) > hypot(b.x - nx, b.z - nz)
            )
          ) {
            a.st = 'look'
            a.t = 1.5 + rn() * 3
            a.tx = undefined
            a.tz = undefined
          } else {
            a.x = nx
            a.z = nz
            a.y = this.y(nx, nz)
          }
          a.ph += (a.v * dt * 4.4) / (o.h * a.s)
        } else {
          a.v = 0
          if (a.t < 0) {
            const k = rn()
            if (a.st === 'graze' ? k < 0.45 : k < 0.7) {
              a.st = a.st === 'graze' ? 'look' : 'graze'
              a.t = a.st === 'graze' ? 8 + rn() * 14 : 2 + rn() * 5
            } else {
              const [x, z] = this.spot(rn)
              a.st = 'walk'
              a.tx = x
              a.tz = z
              a.t = 14
            }
          }
        }
        a.d += ((a.st === 'graze' ? 1 : a.st === 'walk' ? 0.18 : 0) - a.d) * min(1, dt * 1.6)
        a.sw = (a.sw || 0) + ((a.v > 0.05 ? 1 : 0) - (a.sw || 0)) * min(1, dt * 5)
        const i = a.i,
          bob = a.sw * 0.008 * sin(a.ph * 2),
          k = sm(a.d),
          nib = a.st === 'graze' ? 0.05 * sin(time * 5.1 + i) * max(0, sin(time * 0.9 + i * 2)) : 0
        M.makeRotationY(a.a).scale((T.isV ||= new THREE.Vector3(o.w * a.s, a.s, a.s)))
        T.isV.set(o.w * a.s, a.s, a.s)
        M.makeRotationY(a.a)
          .scale(T.isV)
          .setPosition(a.x, a.y + bob, a.z)
        m[0].setMatrixAt(i, M)
        const U = (this.U ||= new M4())
        U.copy(M)
          .multiply(Q.makeTranslation(...o.neck))
          .multiply(T.makeRotationX(o.down * k - 0.05 * sin(time * 0.6 + i)))
        m[1].setMatrixAt(i, U)
        U.multiply(Q.makeTranslation(...o.head))
          .multiply(T.makeRotationX(o.tuck * k + nib + 0.12))
          .multiply(Q.makeRotationY((1 - k) * 0.5 * sin(time * 0.37 + i * 1.9)))
        m[2].setMatrixAt(i, U)
        for (let c = 0; c < 4; c++) {
          const [x, zf, zb] = o.leg,
            s = c % 2 ? 1 : -1,
            w = a.sw * 0.42 * sin(a.ph + [0, PI, PI * 1.5, PI * 0.5][c])
          U.copy(M)
            .multiply(Q.makeTranslation((s * x) / o.w, o.h, c < 2 ? zf : zb))
            .multiply(T.makeRotationX(w))
          m[3].setMatrixAt(i * 4 + c, U)
        }
      }
      for (const x of m) x.instanceMatrix.needsUpdate = true
    }
  }
}
void COL
void floor
